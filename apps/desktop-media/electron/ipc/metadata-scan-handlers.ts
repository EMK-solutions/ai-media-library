import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { app, ipcMain } from "electron";
import {
  IPC_CHANNELS,
  type MetadataScanItemState,
  type MetadataScanPhase,
  type MetadataScanProgressEvent,
  type MetadataScanTriggerSource,
  type ScanFolderMetadataScope,
} from "../../src/shared/ipc";
import {
  getMediaItemMetadataByPaths,
  upsertMediaItemFromFilePath,
} from "../db/media-item-metadata";
import { runPathExtractionForMediaItem } from "../db/media-item-path-extraction";
import {
  finalizeObserveFilesTombstonesForScan,
  getObservedFileStateByPaths,
  contentHashByPaths,
  observeFiles,
  storeUncappedContentHash,
} from "../db/file-identity";
import { reconcileEmptiedFolders } from "./reconcile-emptied-folders";
import {
  reconcileFolder,
  purgeDeletedMediaItems,
  hardPurgeSoftDeletedMediaItemsByIds,
} from "../db/media-item-reconciliation";
import { preserveCatalogRowsForRenames } from "../db/apply-catalog-path-moves";
import { applyNameChanges } from "../db/apply-name-changes";
import { listPhotosWithoutName } from "../db/name-change-catalog";
import {
  DEFAULT_LIBRARY_ID,
  markFoldersMetadataScanned,
  pruneFolderAnalysisStatusesNotInSet,
} from "../db/folder-analysis-status";
import { readSettings } from "../storage";
import { emitMetadataScanProgress } from "./progress-emitters";
import { runningMetadataScanJobs } from "./state";
import type { RunningMetadataScanJob } from "./types";
import {
  collectFoldersRecursivelyWithProgress,
  collectLibraryFileEntriesForFoldersWithProgress,
} from "./folder-utils";
import { acquirePowerSave, releasePowerSave } from "./power-save-manager";
import {
  hasCachedGeocoderData,
  isGeocoderReady,
  initGeocoder,
  reverseGeocodeBatch,
} from "../geocoder/reverse-geocoder";
import { getMediaItemsNeedingGpsGeocoding, updateMediaItemLocationFromGps } from "../db/media-item-geocoding";
import { resolveGeonamesPath } from "../app-paths";
import { buildIncrementalMetadataScanPlan } from "../lib/folder-tree-quick-scan-incremental-metadata";
import {
  entriesMissingContentHash,
  entriesOverFingerprintCap,
  metadataScanPhaseStep,
  partitionMetadataScanEntries,
  planMetadataScanPhases,
  readMetadataScanEntrySizes,
} from "../lib/metadata-scan-waves";

const FOLDER_SCAN_TIMESTAMP_BATCH_SIZE = 25;

export interface MetadataScanRunResult {
  jobId: string;
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  failed: number;
  cancelled: number;
  filesWithGps: number;
  geoDataUpdated: number;
  filesNeedingAiPipelineFollowUp: number;
}

export function registerMetadataScanHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.scanFolderMetadata,
    async (
      _event,
      request: { folderPath: string; recursive?: boolean; scanScope?: "full" | "incremental" },
    ): Promise<{ jobId: string; total: number }> => {
      const folderPath = request.folderPath?.trim();
      if (!folderPath) {
        throw new Error("Folder path is required for metadata scan");
      }
      const recursive = request.recursive === true;
      const scanScope = request.scanScope ?? "full";
      if (scanScope === "incremental") {
        const userDataPath = app.getPath("userData");
        const appSettings = await readSettings(userDataPath);
        const plan = await buildIncrementalMetadataScanPlan({
          rootFolderPath: folderPath,
          movedMatchMode: appSettings.folderScanning.quickScanMovedFileMatchMode,
        });
        return runMetadataScanJob({
          folderPath,
          recursive,
          triggerSource: "manual",
          knownCatalogEntries: plan.knownCatalogEntries,
          incrementalReconcileObservedByFolder: plan.incrementalReconcileObservedByFolder,
          catalogMoves: plan.catalogMoves,
          diskPathsForRename: plan.diskPaths,
          skipFolderSubtreeAnalysisPrune: true,
          scanScope: "incremental",
          unstampedFolderCount: plan.unstampedFolderCount,
        });
      }
      return runMetadataScanJob({
        folderPath,
        recursive,
        triggerSource: "manual",
        scanScope: "full",
      });
    },
  );

  ipcMain.handle(IPC_CHANNELS.cancelMetadataScan, async (_event, jobId: string) => {
    const target = runningMetadataScanJobs.get(jobId);
    const totalJobs = runningMetadataScanJobs.size;
    for (const job of runningMetadataScanJobs.values()) {
      job.cancelled = true;
      if (job.powerSaveToken) {
        releasePowerSave(job.powerSaveToken);
        job.powerSaveToken = undefined;
      }
    }
    console.log(`[metadata-scan][${new Date().toISOString()}] cancel requested jobId=${jobId} targetFound=${target != null} totalJobsCancelled=${totalJobs}`);
    return target != null;
  });

  ipcMain.handle(
    IPC_CHANNELS.getMediaItemsByPaths,
    async (_event, paths: string[]): Promise<ReturnType<typeof getMediaItemMetadataByPaths>> => {
      return getMediaItemMetadataByPaths(paths);
    },
  );

  ipcMain.handle(IPC_CHANNELS.purgeDeletedMediaItems, async () => {
    return purgeDeletedMediaItems();
  });

  ipcMain.handle(IPC_CHANNELS.purgeSoftDeletedMediaItemsByIds, async (_event, mediaItemIds: unknown) => {
    const ids = Array.isArray(mediaItemIds)
      ? mediaItemIds.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [];
    return hardPurgeSoftDeletedMediaItemsByIds(ids);
  });
}

export async function runMetadataScanJob(params: {
  folderPath: string;
  recursive: boolean;
  knownCatalogEntries?: Array<{ folderPath: string; path: string; name: string }>;
  /**
   * When set, reconciliation uses these full per-folder disk observations instead of deriving only
   * from scan entries (required for incremental scope so unrelated files are not soft-deleted).
   */
  incrementalReconcileObservedByFolder?: Map<string, Set<string>>;
  /** Quick-scan move pairs. Applied before reconcile so the old path is not marked deleted. */
  catalogMoves?: Array<{ previousPath: string; newPath: string }>;
  /** Every path still on disk under the scan root. Defaults to the files this job reads. */
  diskPathsForRename?: string[];
  /**
   * When true, skip pruning folder analysis rows not seen in this run (incremental does not observe the whole subtree).
   */
  skipFolderSubtreeAnalysisPrune?: boolean;
  /** Menu-driven scan vs folder-selection auto scan; controls detailed result UI on the renderer. */
  triggerSource?: MetadataScanTriggerSource;
  /** Set for dashboard Play. Omitted for automatic scans so the dock keeps the generic title. */
  scanScope?: ScanFolderMetadataScope;
  /** Folders in an incremental run that still lack `metadata_scanned_at`. */
  unstampedFolderCount?: number;
  /** Optional stable job id (for scheduler-managed runs). */
  jobId?: string;
  /** Optional cancellation signal (for scheduler-managed runs). */
  signal?: AbortSignal;
  /** Optional mirror hook for metadata progress events. */
  onProgressEvent?: (event: MetadataScanProgressEvent) => void;
}): Promise<MetadataScanRunResult> {
  const triggerSource: MetadataScanTriggerSource = params.triggerSource ?? "auto";
  const jobId = params.jobId ?? randomUUID();
  const job: RunningMetadataScanJob = { cancelled: false, triggerSource };
  job.powerSaveToken = acquirePowerSave(`metadata-scan:${params.folderPath}`);
  runningMetadataScanJobs.set(jobId, job);
  let foldersScannedCount = 0;
  let scanPhases: MetadataScanPhase[] = ["preparing", "scanning", "finalizing"];
  const emitProgress = (event: MetadataScanProgressEvent): void => {
    const withStep =
      event.type === "phase-updated"
        ? { ...event, phaseStep: metadataScanPhaseStep(scanPhases, event.phase) }
        : event;
    const reported =
      withStep.type === "phase-updated" && params.scanScope === "incremental"
        ? { ...withStep, foldersScanned: foldersScannedCount }
        : withStep;
    emitMetadataScanProgress(reported);
    params.onProgressEvent?.(reported);
  };
  const abortListener = () => {
    job.cancelled = true;
  };
  if (params.signal) {
    if (params.signal.aborted) {
      job.cancelled = true;
    } else {
      params.signal.addEventListener("abort", abortListener, { once: true });
    }
  }

  let scanEntries: Array<{ folderPath: string; path: string; name: string }>;
  let scanFolders: string[];

  if (params.knownCatalogEntries) {
    scanEntries = params.knownCatalogEntries;
    scanFolders = Array.from(
      new Set([params.folderPath, ...params.knownCatalogEntries.map((entry) => entry.folderPath)]),
    );
  } else {
    const folders = params.recursive
      ? await collectFoldersRecursivelyWithProgress(params.folderPath)
      : [params.folderPath];
    scanFolders = folders;
    scanEntries = await collectLibraryFileEntriesForFoldersWithProgress(folders);
  }

  const items: MetadataScanItemState[] = scanEntries.map((entry) => ({
    path: entry.path,
    name: entry.name,
    status: "pending",
  }));

  let pathExtractionEnabled = true;
  let gpsGeocodingEnabled = false;
  const userDataPath = app.getPath("userData");
  const geonamesPath = resolveGeonamesPath(app);
  try {
    const appSettings = await readSettings(userDataPath);
    pathExtractionEnabled = appSettings.pathExtraction.extractDates;
    gpsGeocodingEnabled = appSettings.folderScanning.detectLocationFromGps;
  } catch {
    // Settings read failure — keep path extraction enabled as default
  }
  const sizeByPath = await readMetadataScanEntrySizes(
    scanEntries.map((entry) => entry.path),
    (filePath) => fs.stat(filePath),
  );
  const { smallEntries, largeEntries } = partitionMetadataScanEntries(scanEntries, sizeByPath);
  const oversizedEntries = entriesOverFingerprintCap(scanEntries, sizeByPath);
  const hashEntries =
    params.scanScope === "full" || params.scanScope === "incremental"
      ? oversizedEntries
      : entriesMissingContentHash(oversizedEntries, contentHashByPaths(oversizedEntries.map((entry) => entry.path)));
  scanPhases = planMetadataScanPhases({
    gpsGeocodingEnabled,
    smallFileCount: smallEntries.length,
    largeFileCount: largeEntries.length,
    oversizedHashCount: hashEntries.length,
  });
  const metadataUserPhaseCount = scanPhases.length;
  const gpsGeocodePhasePlanned = gpsGeocodingEnabled;
  const firstPhase = scanPhases[0] ?? "preparing";

  emitProgress({
    type: "job-started",
    jobId,
    folderPath: params.folderPath,
    recursive: params.recursive,
    triggerSource,
    total: items.length,
    items,
    metadataUserPhaseCount,
    gpsGeocodingEnabled,
    initialPhase: firstPhase,
    initialPhaseTotal: firstPhase === "large-files" ? largeEntries.length : smallEntries.length,
    ...(params.scanScope
      ? { scanScope: params.scanScope, unstampedFolderCount: params.unstampedFolderCount ?? 0 }
      : {}),
  });

  const scanT0 = Date.now();
  const startedAt = new Date(scanT0).toISOString();
  const scanTs = () => `${new Date().toISOString()} +${Date.now() - scanT0}ms`;
  console.log(`[metadata-scan][${scanTs()}] job-started jobId=${jobId} total=${scanEntries.length}`);

  emitProgress({
    type: "phase-updated",
    jobId,
    phase: firstPhase,
    processed: 0,
    total: firstPhase === "large-files" ? largeEntries.length : smallEntries.length,
  });

  const PHASE_THROTTLE = 5;
  const YIELD_INTERVAL = 5;
  const entriesByFolder = new Map<string, string[]>();
  for (const entry of scanEntries) {
    const current = entriesByFolder.get(entry.folderPath);
    if (current) {
      current.push(entry.path);
    } else {
      entriesByFolder.set(entry.folderPath, [entry.path]);
    }
  }

  let preparingProcessed = 0;
  let lastEmittedPreparing = 0;
  const preparingTotal = smallEntries.length;
  let foldersPreparedCount = 0;
  const pathMoves: Array<{ previousPath: string; newPath: string }> = [];
  const smallPathSet = new Set(smallEntries.map((entry) => entry.path));
  const smallByFolder = new Map<string, string[]>();
  for (const [folderPath, paths] of entriesByFolder) {
    const smallPaths = paths.filter((filePath) => smallPathSet.has(filePath));
    if (smallPaths.length > 0) smallByFolder.set(folderPath, smallPaths);
  }
  for (const [folderPath, paths] of smallByFolder) {
    if (job.cancelled) break;
    await observeFiles(
      paths,
      folderPath,
      DEFAULT_LIBRARY_ID,
      (folderProcessed) => {
        const current = preparingProcessed + folderProcessed;
        if (
          lastEmittedPreparing === 0 ||
          current - lastEmittedPreparing >= PHASE_THROTTLE ||
          current === preparingTotal
        ) {
          lastEmittedPreparing = current;
          emitProgress({
            type: "phase-updated",
            jobId,
            phase: "preparing",
            processed: current,
            total: preparingTotal,
          });
        }
      },
      () => job.cancelled,
      (previousPath, newPath) => {
        pathMoves.push({ previousPath, newPath });
      },
      true,
    );
    if (job.cancelled) {
      console.log(`[metadata-scan][${scanTs()}] preparing CANCELLED after observeFiles jobId=${jobId} processed=${preparingProcessed}/${preparingTotal}`);
      break;
    }
    foldersPreparedCount += 1;
    preparingProcessed += paths.length;
  }

  const smallObserveFinished =
    !job.cancelled && (smallEntries.length === 0 || foldersPreparedCount === smallByFolder.size);
  let prepareCompletedFully = smallObserveFinished && largeEntries.length === 0;
  if (prepareCompletedFully) {
    finalizeObserveFilesTombstonesForScan(entriesByFolder, DEFAULT_LIBRARY_ID);
  }

  const filesCreated: Array<{ path: string; name: string }> = [];
  const filesUpdated: Array<{ path: string; name: string }> = [];
  const filesFailed: Array<{ path: string; name: string; error?: string }> = [];
  const filesDeleted: Array<{ id: string; sourcePath: string }> = [];

  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let failed = 0;
  let cancelled = 0;
  let scanningProcessed = 0;
  let filesNeedingAiPipelineFollowUp = 0;
  let geoDataUpdated = 0;
  let filesWithGps = 0;
  let ratingConflicts = 0;
  const observedFolders = new Set<string>([params.folderPath]);
  const folderTouchMap = new Map<
    string,
    { created: number; updated: number; needsAiFollowUp: number }
  >();
  const folderScanRemaining = new Map(
    Array.from(entriesByFolder.entries()).map(([folderPath, paths]) => [folderPath, paths.length]),
  );
  const completedFolderScanBatch = new Set<string>();
  const persistedFolderScanPaths = new Set<string>();
  const queueCompletedFolderScan = (folderPath: string): void => {
    if (persistedFolderScanPaths.has(folderPath) || completedFolderScanBatch.has(folderPath)) return;
    completedFolderScanBatch.add(folderPath);
    if (entriesByFolder.has(folderPath)) foldersScannedCount += 1;
    if (completedFolderScanBatch.size >= FOLDER_SCAN_TIMESTAMP_BATCH_SIZE) {
      flushCompletedFolderScanBatch();
    }
  };
  const flushCompletedFolderScanBatch = (): void => {
    if (completedFolderScanBatch.size === 0) return;
    const folderPaths = Array.from(completedFolderScanBatch);
    markFoldersMetadataScanned(folderPaths, undefined, DEFAULT_LIBRARY_ID);
    for (const folderPath of folderPaths) {
      persistedFolderScanPaths.add(folderPath);
    }
    completedFolderScanBatch.clear();
  };
  const FINALIZING_TOTAL = 3;
  const emitFinalizingProgress = (processed: number): void => {
    if (job.cancelled) return;
    emitProgress({
      type: "phase-updated",
      jobId,
      phase: "finalizing",
      processed,
      total: FINALIZING_TOTAL,
      gpsGeocodingEnabled: gpsGeocodePhasePlanned,
      geoDataUpdated,
    });
  };

  try {
    if (!job.cancelled) {
      for (const folderPath of scanFolders) {
        if (!entriesByFolder.has(folderPath)) {
          queueCompletedFolderScan(folderPath);
        }
      }
      flushCompletedFolderScanBatch();

      const runMetadataPass = async (
        passEntries: Array<{ folderPath: string; path: string; name: string }>,
        passPhase: "scanning" | "large-files",
      ): Promise<void> => {
        console.log(`[metadata-scan][${scanTs()}] ${passPhase} phase START total=${passEntries.length}`);
        emitProgress({
          type: "phase-updated",
          jobId,
          phase: passPhase,
          processed: 0,
          total: passEntries.length,
        });
        if (passEntries.length === 0) return;

        const catalogState = {
          rootFolderPath: params.folderPath,
          diskPaths: params.diskPathsForRename ?? scanEntries.map((entry) => entry.path),
          observedByPath: getObservedFileStateByPaths(scanEntries.map((entry) => entry.path)),
        };
        const listedMoves = new Set(pathMoves.map((move) => move.newPath));
        pathMoves.push(...(await applyNameChanges(catalogState)).filter((move) => !listedMoves.has(move.newPath)));
        preserveCatalogRowsForRenames({ ...catalogState, catalogMoves: params.catalogMoves ?? [] });
        const observedByPath = getObservedFileStateByPaths(passEntries.map((entry) => entry.path));

        let passProcessed = 0;
        for (const entry of passEntries) {
          if (job.cancelled) {
            cancelled += scanEntries.length - scanningProcessed;
            return;
          }
          const passObserved = observedByPath[entry.path];

        const upsert = await upsertMediaItemFromFilePath({
          filePath: entry.path,
          observedState: passObserved,
        });

        if (upsert.hasRatingConflict) ratingConflicts += 1;
        if (upsert.status === "failed") {
          failed += 1;
          filesFailed.push({
            path: entry.path,
            name: entry.name,
            error: upsert.error,
          });
        } else if (upsert.status === "created") {
          created += 1;
          filesCreated.push({ path: entry.path, name: entry.name });
          const fp = entry.folderPath;
          const cur = folderTouchMap.get(fp) ?? { created: 0, updated: 0, needsAiFollowUp: 0 };
          cur.created += 1;
          if (upsert.needsAiPipelineFollowUp === true) {
            cur.needsAiFollowUp += 1;
            filesNeedingAiPipelineFollowUp += 1;
          }
          folderTouchMap.set(fp, cur);
        } else if (upsert.status === "updated") {
          updated += 1;
          filesUpdated.push({ path: entry.path, name: entry.name });
          const fp = entry.folderPath;
          const cur = folderTouchMap.get(fp) ?? { created: 0, updated: 0, needsAiFollowUp: 0 };
          cur.updated += 1;
          if (upsert.needsAiPipelineFollowUp === true) {
            cur.needsAiFollowUp += 1;
            filesNeedingAiPipelineFollowUp += 1;
          }
          folderTouchMap.set(fp, cur);
        } else {
          unchanged += 1;
        }

        if (pathExtractionEnabled && upsert.mediaItemId && upsert.status !== "failed" && upsert.status !== "unchanged") {
          try {
            runPathExtractionForMediaItem({
              filePath: entry.path,
              mediaItemId: upsert.mediaItemId,
              photoTakenAt: upsert.photoTakenAt ?? null,
              photoTakenPrecision: (upsert.photoTakenPrecision as "year" | "month" | "day" | "instant") ?? null,
              fileCreatedAt: upsert.fileCreatedAt ?? null,
            });
          } catch {
            // Path extraction is best-effort; never block the scan pipeline
          }
        }
        scanningProcessed += 1;
        const remainingForFolder = (folderScanRemaining.get(entry.folderPath) ?? 1) - 1;
        if (remainingForFolder <= 0) {
          folderScanRemaining.delete(entry.folderPath);
          queueCompletedFolderScan(entry.folderPath);
        } else {
          folderScanRemaining.set(entry.folderPath, remainingForFolder);
        }

        if (scanningProcessed % YIELD_INTERVAL === 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }

        if (upsert.status !== "unchanged") {
          emitProgress({
            type: "item-updated",
            jobId,
            currentFolderPath: entry.folderPath,
            item: {
              path: entry.path,
              name: entry.name,
              status: upsert.status === "failed" ? "failed" : "success",
              action:
                upsert.status === "failed"
                  ? "failed"
                  : upsert.status === "created"
                    ? "created"
                    : upsert.status === "updated"
                      ? "updated"
                      : "unchanged",
              mediaItemId: upsert.mediaItemId,
              error: upsert.error,
            },
          });
        }

        passProcessed += 1;
        if (passProcessed % PHASE_THROTTLE === 0 || passProcessed === passEntries.length) {
          emitProgress({
            type: "phase-updated",
            jobId,
            phase: passPhase,
            processed: passProcessed,
            total: passEntries.length,
          });
        }
        }
      };

      if (smallEntries.length > 0 || largeEntries.length === 0) {
        await runMetadataPass(smallEntries, "scanning");
      }
      if (!job.cancelled && largeEntries.length > 0) {
        const largeByFolder = new Map<string, string[]>();
        for (const entry of largeEntries) {
          const current = largeByFolder.get(entry.folderPath);
          if (current) current.push(entry.path);
          else largeByFolder.set(entry.folderPath, [entry.path]);
        }
        emitProgress({
          type: "phase-updated",
          jobId,
          phase: "large-files",
          processed: 0,
          total: largeEntries.length,
        });
        for (const [folderPath, paths] of largeByFolder) {
          if (job.cancelled) break;
          await observeFiles(
            paths,
            folderPath,
            DEFAULT_LIBRARY_ID,
            undefined,
            () => job.cancelled,
            (previousPath, newPath) => {
              pathMoves.push({ previousPath, newPath });
            },
            true,
          );
        }
        if (!job.cancelled) {
          finalizeObserveFilesTombstonesForScan(entriesByFolder, DEFAULT_LIBRARY_ID);
          prepareCompletedFully = true;
          await runMetadataPass(largeEntries, "large-files");
        }
      }
      if (!job.cancelled) {
        queueCompletedFolderScan(params.folderPath);
        flushCompletedFolderScanBatch();
      }
    } else {
      cancelled = scanEntries.length;
      console.log(`[metadata-scan][${scanTs()}] scanning phase SKIPPED (cancelled) jobId=${jobId} total=${scanEntries.length}`);
    }
    let scannedMediaItemIds: string[] = [];
    if (!job.cancelled && scanEntries.length > 0) {
      const scannedPaths = scanEntries.map((entry) => entry.path);
      const metaByPath = getMediaItemMetadataByPaths(scannedPaths);
      const scannedRows = Object.values(metaByPath);
      scannedMediaItemIds = scannedRows.map((row) => row.id);
      filesWithGps = scannedRows.filter((row) => row.latitude != null && row.longitude != null).length;
    }

    // --- GPS reverse geocoding phase ---
    // Include every cataloged item in the scanned paths, not only created/updated rows,
    // so turning on "detect location from GPS" after an earlier scan still backfills country/city.
    if (!job.cancelled && gpsGeocodingEnabled && scannedMediaItemIds.length > 0) {
      try {
        const GPS_BATCH_SIZE = 500;
        const itemsToGeocode = getMediaItemsNeedingGpsGeocoding(scannedMediaItemIds);
        emitProgress({
          type: "phase-updated",
          jobId,
          phase: "geocoding",
          processed: 0,
          total: itemsToGeocode.length,
          gpsGeocodingEnabled,
          geoDataUpdated,
        });
        if (!isGeocoderReady()) {
          const cacheState = hasCachedGeocoderData(geonamesPath) ? "cache" : "download-or-refresh";
          console.log(`[metadata-scan][${scanTs()}] geocoder not ready, initializing source=${cacheState}`);
          await initGeocoder(geonamesPath);
        }
        if (isGeocoderReady()) {
          if (itemsToGeocode.length > 0) {
            console.log(`[metadata-scan][${scanTs()}] geocoding ${itemsToGeocode.length} items with GPS coordinates`);
            for (let i = 0; i < itemsToGeocode.length; i += GPS_BATCH_SIZE) {
              if (job.cancelled) break;
              const batch = itemsToGeocode.slice(i, i + GPS_BATCH_SIZE);
              const points = batch.map((r) => ({ latitude: r.latitude, longitude: r.longitude }));
              const results = await reverseGeocodeBatch(points);
              for (let j = 0; j < batch.length; j++) {
                const loc = results[j];
                if (loc) {
                  const changed = updateMediaItemLocationFromGps(batch[j].id, loc);
                  geoDataUpdated += changed;
                }
              }
              emitProgress({
                type: "phase-updated",
                jobId,
                phase: "geocoding",
                processed: Math.min(i + batch.length, itemsToGeocode.length),
                total: itemsToGeocode.length,
                gpsGeocodingEnabled,
                geoDataUpdated,
              });
            }
            console.log(`[metadata-scan][${scanTs()}] geocoding complete geoDataUpdated=${geoDataUpdated}`);
          } else {
            console.log(`[metadata-scan][${scanTs()}] geocoding skipped no items needing GPS location update`);
            emitProgress({
              type: "phase-updated",
              jobId,
              phase: "geocoding",
              processed: 0,
              total: 0,
              gpsGeocodingEnabled,
              geoDataUpdated,
            });
          }
        }
      } catch (geocodeErr) {
        console.error(`[metadata-scan][${scanTs()}] geocoding phase error:`, geocodeErr);
      }
    } else if (!job.cancelled && gpsGeocodingEnabled && scannedMediaItemIds.length === 0) {
      emitProgress({
        type: "phase-updated",
        jobId,
        phase: "geocoding",
        processed: 0,
        total: 0,
        gpsGeocodingEnabled,
        geoDataUpdated,
      });
    }
    if (!job.cancelled && hashEntries.length > 0) {
      emitProgress({
        type: "phase-updated",
        jobId,
        phase: "hashing-large",
        processed: 0,
        total: hashEntries.length,
      });
      let hashed = 0;
      for (const entry of hashEntries) {
        if (job.cancelled) break;
        await storeUncappedContentHash(entry.path);
        hashed += 1;
        emitProgress({
          type: "phase-updated",
          jobId,
          phase: "hashing-large",
          processed: hashed,
          total: hashEntries.length,
        });
        if (hashed % YIELD_INTERVAL === 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }
    }
    emitFinalizingProgress(0);

    if (prepareCompletedFully) {
      let totalSoftDeleted = 0;
      let totalResurrected = 0;
      if (params.incrementalReconcileObservedByFolder !== undefined) {
        // Otherwise the file entry of a removed photo keeps its path, and the next photo there gets no hash.
        finalizeObserveFilesTombstonesForScan(
          new Map([...params.incrementalReconcileObservedByFolder].map(([folder, paths]) => [folder, [...paths]])),
          DEFAULT_LIBRARY_ID,
        );
        for (const [folder, pathsSet] of params.incrementalReconcileObservedByFolder.entries()) {
          const result = reconcileFolder(folder, pathsSet);
          totalSoftDeleted += result.softDeleted;
          totalResurrected += result.resurrected;
          for (const row of result.softDeletedItems) {
            filesDeleted.push({ id: row.id, sourcePath: row.sourcePath });
          }
        }
      } else {
        const observedByFolder = new Map<string, Set<string>>();
        for (const entry of scanEntries) {
          const current = observedByFolder.get(entry.folderPath);
          if (current) {
            current.add(entry.path);
          } else {
            observedByFolder.set(entry.folderPath, new Set([entry.path]));
          }
        }
        for (const [folder, paths] of observedByFolder.entries()) {
          const result = reconcileFolder(folder, paths);
          totalSoftDeleted += result.softDeleted;
          totalResurrected += result.resurrected;
          for (const row of result.softDeletedItems) {
            filesDeleted.push({ id: row.id, sourcePath: row.sourcePath });
          }
        }
        if (!params.knownCatalogEntries) {
          const withoutFiles = scanFolders.filter((folder) => !observedByFolder.has(folder));
          const emptied = await reconcileEmptiedFolders(withoutFiles, DEFAULT_LIBRARY_ID);
          totalSoftDeleted += emptied.length;
          filesDeleted.push(...emptied);
        }
      }
      const listedIds = new Set(filesDeleted.map((file) => file.id));
      const withoutName = listPhotosWithoutName(startedAt).filter((photo) => !listedIds.has(photo.id));
      totalSoftDeleted += withoutName.length;
      filesDeleted.push(...withoutName);
      if (totalSoftDeleted > 0 || totalResurrected > 0) {
        console.log(
          `[metadata-scan][${scanTs()}] reconciliation softDeleted=${totalSoftDeleted} resurrected=${totalResurrected}`,
        );
      }
    }
    emitFinalizingProgress(1);

    if (!job.cancelled && params.recursive && !params.skipFolderSubtreeAnalysisPrune) {
      for (const folderPath of scanFolders) {
        observedFolders.add(folderPath);
      }
      pruneFolderAnalysisStatusesNotInSet(params.folderPath, observedFolders, DEFAULT_LIBRARY_ID);
    }
    emitFinalizingProgress(2);
    emitFinalizingProgress(3);
  } finally {
    flushCompletedFolderScanBatch();
    if (job.powerSaveToken) {
      releasePowerSave(job.powerSaveToken);
      job.powerSaveToken = undefined;
    }
    console.log(
      `[metadata-scan][${scanTs()}] job-completed jobId=${jobId} created=${created} updated=${updated} unchanged=${unchanged} failed=${failed} cancelled=${cancelled} filesWithGPS=${filesWithGps} geoDataUpdated=${geoDataUpdated} needsAiFollowUp=${filesNeedingAiPipelineFollowUp}`,
    );
    const foldersTouched = Array.from(folderTouchMap.entries())
      .map(([folderPath, counts]) => ({
        folderPath,
        created: counts.created,
        updated: counts.updated,
        needsAiFollowUp: counts.needsAiFollowUp,
      }))
      .sort((a, b) => a.folderPath.localeCompare(b.folderPath));

    emitProgress({
      type: "job-completed",
      jobId,
      folderPath: params.folderPath,
      recursive: params.recursive,
      triggerSource,
      total: scanEntries.length,
      created,
      updated,
      unchanged,
      failed,
      cancelled,
      gpsGeocodingEnabled,
      geoDataUpdated,
      ratingConflicts,
      scanCancelled: cancelled > 0,
      filesCreated,
      filesUpdated,
      filesFailed,
      pathMoves,
      filesDeleted,
      filesNeedingAiPipelineFollowUp,
      foldersTouched,
    });
    runningMetadataScanJobs.delete(jobId);
    if (params.signal) {
      params.signal.removeEventListener("abort", abortListener);
    }
  }

  return {
    jobId,
    total: scanEntries.length,
    created,
    updated,
    unchanged,
    failed,
    cancelled,
    filesWithGps,
    geoDataUpdated,
    filesNeedingAiPipelineFollowUp,
  };
}
