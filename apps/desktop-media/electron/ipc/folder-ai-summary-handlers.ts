import path from "node:path";
import { performance } from "node:perf_hooks";
import { app, ipcMain } from "electron";
import {
  IPC_CHANNELS,
  inferCatalogMediaKind,
  type FolderAiFailedFileItem,
  type FolderAiPipelineKind,
  type FolderAiSummaryOverviewRequestOptions,
  type FolderAiSummaryOverviewReport,
  type FolderAiSummaryReport,
  type FolderAiWronglyRotatedImagesPageRequest,
  type FolderAiWronglyRotatedImagesPageResult,
  type FolderSummaryCardId,
  type FolderTreeQuickScanBreakdown,
  type FolderTreeQuickScanResult,
  type FolderTreeScanSummary,
} from "../../src/shared/ipc";
import { FOLDER_STATUS_JOBS } from "../../src/shared/folder-status";
import { computeFolderTreeQuickScanDiff, folderTreeQuickScanResultFromDiff } from "../lib/folder-tree-quick-scan-engine";
import { buildFolderTreeQuickScanBreakdown } from "../lib/folder-tree-quick-scan-subfolder-rows";
import { readSettings } from "../storage";
import { getDesktopDatabase } from "../db/client";
import { getFolderAiCoverage, getFolderAiRollupsForPaths } from "../db/folder-ai-coverage";
import { getFolderStatusProgress } from "../db/folder-status-progress";
import { readFaceCoverageQueryOptions } from "../lib/face-coverage-settings";
import { getWronglyRotatedImagesPage } from "../db/folder-ai-wrongly-rotated-images";
import { getFolderFaceSummaryReport } from "../db/folder-face-summary";
import { getFolderSummaryOverview } from "../db/folder-summary-overview";
import { readDirectFolderChildren, readFolderChildren } from "../fs-media";
import { registerFolderFaceSummaryStreamHandlers } from "./folder-face-summary-stream";
import { registerFolderSpeechSummaryStreamHandlers } from "./folder-speech-summary-stream";
import { registerFolderAiSummaryStreamHandlers } from "./folder-ai-summary-table-stream";
import { MULTIMODAL_EMBED_MODEL } from "../semantic-embeddings";
import { registerFolderAiSummaryCacheHandlers } from "./folder-ai-summary-cache-handlers";
import {
  readFolderAiSummaryCachedSlot,
  writeFolderAiSummaryCachedSlot,
  type FolderAiSummaryCacheSlotRequest,
} from "../lib/folder-ai-summary-cache-store";

/** Set to `true` to log `[debug][folder-ai-summary]` lines in the main process. */
const DEBUG_FOLDER_AI_SUMMARY = false;

async function getRotationConfidenceThreshold(): Promise<number> {
  const options = await readFaceCoverageQueryOptions();
  return options.minRotationConfidenceThreshold;
}

function debugFolderAiSummary(message: string, details?: Record<string, unknown>): void {
  if (!DEBUG_FOLDER_AI_SUMMARY) return;
  console.log("[debug][folder-ai-summary]", message, details ?? {});
}

function elapsedSince(startedAt: number): string {
  return `${Math.round(performance.now() - startedAt)}ms`;
}

export function registerFolderAiSummaryHandlers(): void {
  registerFolderAiSummaryCacheHandlers();
  ipcMain.handle(
    IPC_CHANNELS.getFolderAiSummaryOverview,
    async (
      _event,
      folderPath: string,
      options?: FolderAiSummaryOverviewRequestOptions,
    ): Promise<FolderAiSummaryOverviewReport> => {
      const normalized = folderPath?.trim();
      if (!normalized) {
        return {
          selectedWithSubfolders: getFolderSummaryOverview({ folderPath: "", recursive: true }),
          selectedDirectOnly: getFolderSummaryOverview({ folderPath: "", recursive: false }),
          hasDirectSubfolders: false,
          subfolders: [],
        };
      }

      const startedAt = performance.now();
      const includeSubfolders = options?.includeSubfolders !== false;
      const includeSubfolderOverviews = options?.includeSubfolderOverviews === true;
      const overviewCache: FolderAiSummaryCacheSlotRequest = {
        folderPath: normalized,
        slot: "overview",
        bypassCache: options?.bypassCache === true,
        eligible: options?.includeSubfolders === false && !includeSubfolderOverviews,
      };
      const cachedOverview = await readFolderAiSummaryCachedSlot<FolderAiSummaryOverviewReport>(overviewCache);
      if (cachedOverview) return cachedOverview;
      debugFolderAiSummary("overview:start", { folderPath: normalized, includeSubfolders, includeSubfolderOverviews });

      const selectedStartedAt = performance.now();
      const selectedWithSubfolders = getFolderSummaryOverview({ folderPath: normalized, recursive: true });
      const selectedDirectOnly = getFolderSummaryOverview({ folderPath: normalized, recursive: false });
      debugFolderAiSummary("overview:selected-complete", {
        folderPath: normalized,
        elapsed: elapsedSince(selectedStartedAt),
        totalImages: selectedWithSubfolders.totalImages,
        totalVideos: selectedWithSubfolders.totalVideos,
      });

      const childrenStartedAt = performance.now();
      const children = includeSubfolders ? await readDirectFolderChildren(normalized) : [];
      debugFolderAiSummary("overview:children-complete", {
        folderPath: normalized,
        elapsed: elapsedSince(childrenStartedAt),
        directSubfolders: children.length,
      });

      const subfolders = includeSubfolders && includeSubfolderOverviews
        ? children.map((node) => ({
            folderPath: node.path,
            name: node.name,
            overview: getFolderSummaryOverview({ folderPath: node.path, recursive: true }),
          }))
        : [];
      if (includeSubfolders && includeSubfolderOverviews) {
        debugFolderAiSummary("overview:subfolder-overviews-complete", {
          folderPath: normalized,
          elapsed: elapsedSince(childrenStartedAt),
          directSubfolders: subfolders.length,
        });
      }

      debugFolderAiSummary("overview:complete", { folderPath: normalized, elapsed: elapsedSince(startedAt) });

      const overviewReport: FolderAiSummaryOverviewReport = {
        selectedWithSubfolders,
        selectedDirectOnly,
        hasDirectSubfolders: children.length > 0,
        subfolders,
      };
      await writeFolderAiSummaryCachedSlot(overviewCache, overviewReport);
      return overviewReport;
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.getFolderTreeScanSummary,
    async (_event, folderPath: string, _outdatedAfterDays = 7, bypassCache = false): Promise<FolderTreeScanSummary> => {
      const normalized = folderPath?.trim();
      if (!normalized) {
        return {
          hasDirectSubfolders: false,
          quickScan: null,
        };
      }

      const startedAt = performance.now();
      const treeScanCache: FolderAiSummaryCacheSlotRequest = {
        folderPath: normalized,
        slot: "treeScan",
        bypassCache: bypassCache === true,
        eligible: true,
      };
      const cachedTreeScan = await readFolderAiSummaryCachedSlot<FolderTreeScanSummary>(treeScanCache);
      if (cachedTreeScan) return cachedTreeScan;
      debugFolderAiSummary("tree-scan:start", { folderPath: normalized });
      const childrenStartedAt = performance.now();
      const children = await readDirectFolderChildren(normalized);
      debugFolderAiSummary("tree-scan:children-complete", {
        folderPath: normalized,
        elapsed: elapsedSince(childrenStartedAt),
        directSubfolders: children.length,
      });

      let quickScan: FolderTreeQuickScanResult | null = null;
      let quickScanBreakdown: FolderTreeQuickScanBreakdown | undefined;
      try {
        const settings = await readSettings(app.getPath("userData"));
        const diff = await computeFolderTreeQuickScanDiff({
          rootFolderPath: normalized,
          movedMatchMode: settings.folderScanning.quickScanMovedFileMatchMode,
        });
        quickScan = folderTreeQuickScanResultFromDiff(diff);
        quickScanBreakdown = buildFolderTreeQuickScanBreakdown(normalized, children, diff);
      } catch (err) {
        console.warn("[debug][folder-tree-scan] quick scan failed", err);
      }
      debugFolderAiSummary("tree-scan:complete", {
        folderPath: normalized,
        elapsed: elapsedSince(startedAt),
        directSubfolders: children.length,
        quickScanPresent: quickScan != null,
      });

      const treeScanSummary: FolderTreeScanSummary = {
        hasDirectSubfolders: children.length > 0,
        quickScan,
        quickScanBreakdown,
      };
      await writeFolderAiSummaryCachedSlot(treeScanCache, treeScanSummary);
      return treeScanSummary;
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.getFolderAiSummaryReport,
    async (_event, folderPath: string): Promise<FolderAiSummaryReport> => {
      const normalized = folderPath?.trim();
      if (!normalized) {
        return {
          selectedWithSubfolders: getFolderAiCoverage({ folderPath: "", recursive: true }),
          selectedDirectOnly: getFolderAiCoverage({ folderPath: "", recursive: false }),
          subfolders: [],
        };
      }

      const coverageOptions = await readFaceCoverageQueryOptions();
      const coverageParams = {
        minRotationConfidenceThreshold: coverageOptions.minRotationConfidenceThreshold,
        includeVideosInFaceCoverage: coverageOptions.includeVideosInFaceCoverage,
      };
      const selectedWithSubfolders = getFolderAiCoverage({
        folderPath: normalized,
        recursive: true,
        ...coverageParams,
      });
      const selectedDirectOnly = getFolderAiCoverage({
        folderPath: normalized,
        recursive: false,
        ...coverageParams,
      });
      const children = await readFolderChildren(normalized);
      const subfolders = children.map((node) => ({
        folderPath: node.path,
        name: node.name,
        coverage: getFolderAiCoverage({
          folderPath: node.path,
          recursive: true,
          ...coverageParams,
        }),
      }));

      return { selectedWithSubfolders, selectedDirectOnly, subfolders };
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.getFolderFaceSummaryReport,
    async (_event, folderPath: string) => {
      const normalized = folderPath?.trim();
      if (!normalized) {
        return getFolderFaceSummaryReport({
          folderPath: "",
          subfolderPaths: [],
        });
      }
      const children = await readFolderChildren(normalized);
      const coverageOptions = await readFaceCoverageQueryOptions();
      return getFolderFaceSummaryReport({
        folderPath: normalized,
        subfolderPaths: children.map((node) => ({ folderPath: node.path, name: node.name })),
        includeVideosInFaceSummary: coverageOptions.includeVideosInFaceCoverage,
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.getFolderAiCoverage,
    async (_event, folderPath: string, recursive: boolean, sections: unknown, bypassCache = false) => {
      const normalized = folderPath?.trim() ?? "";
      const parsedSections = parseFolderSummarySections(sections);
      const coverageCache: FolderAiSummaryCacheSlotRequest = {
        folderPath: normalized,
        slot: recursive === true ? "coverageRecursive" : "coverageDirect",
        bypassCache: bypassCache === true,
        eligible: normalized.length > 0 && parsedSections == null,
      };
      const cachedCoverage = await readFolderAiSummaryCachedSlot<ReturnType<typeof getFolderAiCoverage>>(coverageCache);
      if (cachedCoverage) return cachedCoverage;
      const coverageOptions = await readFaceCoverageQueryOptions();
      const coverage = getFolderAiCoverage({
        folderPath: normalized,
        recursive: recursive === true,
        minRotationConfidenceThreshold: coverageOptions.minRotationConfidenceThreshold,
        includeVideosInFaceCoverage: coverageOptions.includeVideosInFaceCoverage,
        includeSpeechLanguages: true,
        sections: parsedSections,
      });
      await writeFolderAiSummaryCachedSlot(coverageCache, coverage);
      return coverage;
    },
  );

  ipcMain.handle(IPC_CHANNELS.getFolderAiRollupsBatch, async (_event, folderPaths: unknown) => {
    if (!Array.isArray(folderPaths)) {
      return {};
    }
    const paths = folderPaths.filter((p): p is string => typeof p === "string");
    const coverageOptions = await readFaceCoverageQueryOptions();
    return getFolderAiRollupsForPaths(paths, undefined, {
      includeVideosInFaceCoverage: coverageOptions.includeVideosInFaceCoverage,
    });
  });

  ipcMain.handle(IPC_CHANNELS.getFolderStatusProgress, async (_event, folderPaths: unknown, jobs: unknown) => {
    if (!Array.isArray(folderPaths) || !Array.isArray(jobs)) return {};
    const { includeVideosInFaceCoverage } = await readFaceCoverageQueryOptions();
    return getFolderStatusProgress(
      folderPaths.filter((p): p is string => typeof p === "string"),
      FOLDER_STATUS_JOBS.filter((job) => jobs.includes(job)),
      { includeVideosInFaceCoverage },
    );
  });

  ipcMain.handle(
    IPC_CHANNELS.getFolderAiFailedFiles,
    async (
      _event,
      folderPath: string,
      pipeline: FolderAiPipelineKind,
      recursive: boolean,
    ): Promise<FolderAiFailedFileItem[]> => {
      const normalized = folderPath?.trim();
      if (!normalized) return [];
      const db = getDesktopDatabase();
      const { whereSql, whereArgs } = buildFolderWhere("mi.source_path", normalized, recursive === true);
      let rows: Array<{
        source_path: string;
        filename: string | null;
        mime_type: string | null;
        failed_at: string | null;
        error_text: string | null;
      }> = [];

      if (pipeline === "photo") {
        rows = db
          .prepare(
            `SELECT
               mi.source_path,
               mi.filename,
               mi.mime_type,
               mi.photo_analysis_failed_at AS failed_at,
               mi.photo_analysis_error AS error_text
             FROM media_items mi
             WHERE mi.photo_analysis_failed_at IS NOT NULL
               AND (
                 mi.photo_analysis_processed_at IS NULL
                 OR mi.photo_analysis_failed_at >= mi.photo_analysis_processed_at
               )
               ${whereSql}
             ORDER BY mi.photo_analysis_failed_at DESC, mi.source_path COLLATE NOCASE ASC`,
          )
          .all(...whereArgs) as typeof rows;
      } else if (pipeline === "face") {
        rows = db
          .prepare(
            `SELECT
               mi.source_path,
               mi.filename,
               mi.mime_type,
               mi.face_detection_failed_at AS failed_at,
               mi.face_detection_error AS error_text
             FROM media_items mi
             WHERE mi.face_detection_failed_at IS NOT NULL
               AND (
                 mi.face_detection_processed_at IS NULL
                 OR mi.face_detection_failed_at >= mi.face_detection_processed_at
               )
               ${whereSql}
             ORDER BY mi.face_detection_failed_at DESC, mi.source_path COLLATE NOCASE ASC`,
          )
          .all(...whereArgs) as typeof rows;
      } else if (pipeline === "speech") {
        rows = db
          .prepare(
            `SELECT
               mi.source_path,
               mi.filename,
               mi.mime_type,
               mi.speech_analysis_failed_at AS failed_at,
               mi.speech_analysis_error AS error_text
             FROM media_items mi
             WHERE mi.speech_analysis_failed_at IS NOT NULL
               AND (
                 mi.speech_analysis_processed_at IS NULL
                 OR mi.speech_analysis_failed_at >= mi.speech_analysis_processed_at
               )
               ${whereSql}
             ORDER BY mi.speech_analysis_failed_at DESC, mi.source_path COLLATE NOCASE ASC`,
          )
          .all(...whereArgs) as typeof rows;
      } else {
        rows = db
          .prepare(
            `SELECT
               mi.source_path,
               mi.filename,
               mi.mime_type,
               me.updated_at AS failed_at,
               me.last_error AS error_text
             FROM media_embeddings me
             INNER JOIN media_items mi ON mi.id = me.media_item_id
             WHERE me.embedding_type = 'image'
               AND me.model_version = ?
               AND me.embedding_status = 'failed'
               ${whereSql}
             ORDER BY me.updated_at DESC, mi.source_path COLLATE NOCASE ASC`,
          )
          .all(MULTIMODAL_EMBED_MODEL, ...whereArgs) as typeof rows;
      }

      return rows.map((row) => ({
        path: row.source_path,
        name: row.filename?.trim() || path.basename(row.source_path),
        mediaKind: inferCatalogMediaKind(row.source_path, row.mime_type),
        failedAt: row.failed_at,
        error: row.error_text,
      }));
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.getFolderAiWronglyRotatedImages,
    async (
      _event,
      request: FolderAiWronglyRotatedImagesPageRequest,
    ): Promise<FolderAiWronglyRotatedImagesPageResult> => {
      return getWronglyRotatedImagesPage({
        folderPath: request.folderPath,
        recursive: request.recursive === true,
        page: request.page,
        pageSize: request.pageSize,
        minConfidenceThreshold: await getRotationConfidenceThreshold(),
      });
    },
  );

  registerFolderFaceSummaryStreamHandlers();
  registerFolderSpeechSummaryStreamHandlers();
  registerFolderAiSummaryStreamHandlers();
}

function buildFolderWhere(
  sourcePathField: string,
  folderPath: string,
  recursive: boolean,
): { whereSql: string; whereArgs: string[] } {
  const sep = folderPath.includes("/") ? "/" : "\\";
  const folderPrefix = folderPath.endsWith(sep) ? folderPath : `${folderPath}${sep}`;
  const escapedPrefix = folderPrefix.replace(/[%_~]/g, "~$&") + "%";
  if (recursive) {
    return {
      whereSql: `AND ${sourcePathField} LIKE ? ESCAPE '~'`,
      whereArgs: [escapedPrefix],
    };
  }
  return {
    whereSql:
      `AND ${sourcePathField} LIKE ? ESCAPE '~' ` +
      `AND instr(substr(${sourcePathField}, length(?) + 1), ?) = 0`,
    whereArgs: [escapedPrefix, folderPrefix, sep],
  };
}

const FOLDER_SUMMARY_CARDS = ["photo", "face", "semantic", "rotation", "speech", "geo"] as const;

function parseFolderSummarySections(value: unknown): FolderSummaryCardId[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const sections = value.filter(
    (item): item is FolderSummaryCardId =>
      typeof item === "string" && (FOLDER_SUMMARY_CARDS as readonly string[]).includes(item),
  );
  return sections.length > 0 ? sections : undefined;
}
