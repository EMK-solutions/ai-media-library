/** Hours the folder analysis summary may be reused. `0` always recalculates. */
export const FOLDER_AI_SUMMARY_CACHE_TTL_HOUR_OPTIONS = [0, 1, 4, 24] as const;

export type FolderAiSummaryCacheTtlHours = (typeof FOLDER_AI_SUMMARY_CACHE_TTL_HOUR_OPTIONS)[number];

export const DEFAULT_FOLDER_AI_SUMMARY_CACHE_TTL_HOURS: FolderAiSummaryCacheTtlHours = 4;

export type FolderAiSummaryCacheSlot = "overview" | "treeScan" | "coverageRecursive" | "coverageDirect";

export interface FolderAiSummaryCachePolicy {
  ttlHours: number;
  fingerprint: string;
}

export function sanitizeFolderAiSummaryCacheTtlHours(value: unknown): FolderAiSummaryCacheTtlHours {
  const rounded = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : DEFAULT_FOLDER_AI_SUMMARY_CACHE_TTL_HOURS;
  if (rounded === 0 || rounded === 1 || rounded === 4 || rounded === 24) return rounded;
  return DEFAULT_FOLDER_AI_SUMMARY_CACHE_TTL_HOURS;
}

export function folderAiSummaryCacheTtlMs(ttlHours: number): number {
  return ttlHours * 60 * 60 * 1000;
}

/** True when a snapshot is inside the current reuse window. A zero TTL never hits. */
export function isFolderAiSummaryCacheFresh(computedAtMs: number, ttlHours: number, nowMs: number): boolean {
  if (ttlHours <= 0 || !Number.isFinite(computedAtMs)) return false;
  return nowMs - computedAtMs < folderAiSummaryCacheTtlMs(ttlHours);
}

export function buildFolderAiSummaryCacheFingerprint(input: {
  markFolderScanOutdatedAfterDays: number;
  minRotationConfidenceThreshold: number;
  includeVideosInFaceCoverage: boolean;
  quickScanMovedFileMatchMode: string;
}): string {
  return [
    input.markFolderScanOutdatedAfterDays,
    input.minRotationConfidenceThreshold,
    input.includeVideosInFaceCoverage ? "videos" : "images",
    input.quickScanMovedFileMatchMode,
  ].join("|");
}

/** Slash-normalized, case-insensitive path used as the cache key. */
export function normalizeFolderAiSummaryCachePath(folderPath: string): string {
  return folderPath.trim().replace(/[\\/]+/g, "/").replace(/\/+$/, "").toLowerCase();
}

/** Cached row must be dropped when it is the changed folder, an ancestor, or a descendant. */
export function folderAiSummaryCachePathAffected(cachedPath: string, changedPath: string): boolean {
  const cached = normalizeFolderAiSummaryCachePath(cachedPath);
  const changed = normalizeFolderAiSummaryCachePath(changedPath);
  if (!cached || !changed) return false;
  if (cached === changed) return true;
  return cached.startsWith(`${changed}/`) || changed.startsWith(`${cached}/`);
}
