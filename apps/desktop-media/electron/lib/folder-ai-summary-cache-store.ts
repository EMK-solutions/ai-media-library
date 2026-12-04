import { app } from "electron";
import type {
  FolderAiSummaryCacheSaveRequest,
  FolderAiSummaryCacheSaveResult,
  FolderAiSummaryCacheSnapshot,
} from "../../src/shared/ipc";
import {
  type FolderAiSummaryCachePolicy,
  type FolderAiSummaryCacheSlot,
  buildFolderAiSummaryCacheFingerprint,
  sanitizeFolderAiSummaryCacheTtlHours,
} from "../../src/shared/folder-ai-summary-cache";
import { getDesktopDatabase } from "../db/client";
import {
  invalidateFolderAiSummaryCache,
  readFolderAiSummaryCacheSlot,
  readFolderAiSummaryCacheSnapshot,
  saveFolderAiSummaryCacheSnapshot,
  writeFolderAiSummaryCacheSlot,
} from "../db/folder-ai-summary-cache";
import { readSettings } from "../storage";

export interface FolderAiSummaryCacheSlotRequest {
  folderPath: string;
  slot: FolderAiSummaryCacheSlot;
  bypassCache: boolean;
  eligible: boolean;
}

export async function readFolderAiSummaryCachePolicy(): Promise<FolderAiSummaryCachePolicy> {
  const settings = await readSettings(app.getPath("userData"));
  const scanning = settings.folderScanning;
  return {
    ttlHours: sanitizeFolderAiSummaryCacheTtlHours(scanning?.folderAiSummaryCacheTtlHours),
    fingerprint: buildFolderAiSummaryCacheFingerprint({
      markFolderScanOutdatedAfterDays: scanning?.markFolderScanOutdatedAfterDays ?? 30,
      minRotationConfidenceThreshold: settings.wrongImageRotationDetection?.minConfidenceThreshold ?? 0.9,
      includeVideosInFaceCoverage: settings.faceDetection?.detectFacesInVideoFiles ?? true,
      quickScanMovedFileMatchMode: scanning?.quickScanMovedFileMatchMode ?? "name-size",
    }),
  };
}

export async function readFolderAiSummaryCachedSlot<T>(request: FolderAiSummaryCacheSlotRequest): Promise<T | null> {
  if (!request.eligible || request.bypassCache) return null;
  try {
    const policy = await readFolderAiSummaryCachePolicy();
    if (policy.ttlHours <= 0) return null;
    return readFolderAiSummaryCacheSlot<T>(getDesktopDatabase(), request.folderPath, request.slot, policy, Date.now());
  } catch (error) {
    console.warn("[folder-ai-summary-cache] read failed", error);
    return null;
  }
}

export async function writeFolderAiSummaryCachedSlot<T>(
  request: FolderAiSummaryCacheSlotRequest,
  value: T,
): Promise<void> {
  if (!request.eligible || request.bypassCache) return;
  try {
    const policy = await readFolderAiSummaryCachePolicy();
    if (policy.ttlHours <= 0) return;
    writeFolderAiSummaryCacheSlot(getDesktopDatabase(), request.folderPath, request.slot, value, policy, Date.now());
  } catch (error) {
    console.warn("[folder-ai-summary-cache] write failed", error);
  }
}

export async function readFreshFolderAiSummarySnapshot(folderPath: string): Promise<FolderAiSummaryCacheSnapshot | null> {
  try {
    const policy = await readFolderAiSummaryCachePolicy();
    if (policy.ttlHours <= 0) return null;
    return readFolderAiSummaryCacheSnapshot(getDesktopDatabase(), folderPath, policy, Date.now());
  } catch (error) {
    console.warn("[folder-ai-summary-cache] snapshot read failed", error);
    return null;
  }
}

export async function saveFreshFolderAiSummarySnapshot(
  request: FolderAiSummaryCacheSaveRequest,
): Promise<FolderAiSummaryCacheSaveResult | null> {
  try {
    const policy = await readFolderAiSummaryCachePolicy();
    if (policy.ttlHours <= 0) return null;
    const computedAtMs = Date.now();
    saveFolderAiSummaryCacheSnapshot(getDesktopDatabase(), request, policy.fingerprint, computedAtMs);
    return { computedAtMs, fingerprint: policy.fingerprint };
  } catch (error) {
    console.warn("[folder-ai-summary-cache] snapshot save failed", error);
    return null;
  }
}

export function invalidateStoredFolderAiSummaryCache(changedPaths: string[]): void {
  try {
    invalidateFolderAiSummaryCache(getDesktopDatabase(), changedPaths);
  } catch (error) {
    console.warn("[folder-ai-summary-cache] invalidate failed", error);
  }
}
