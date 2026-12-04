import type {
  FolderAiCoverageReport,
  FolderAiSummaryCacheSaveRequest,
  FolderAiSummaryCacheSnapshot,
  FolderAiSummaryOverviewReport,
  FolderTreeScanSummary,
} from "../../src/shared/ipc";
import {
  type FolderAiSummaryCachePolicy,
  type FolderAiSummaryCacheSlot,
  folderAiSummaryCachePathAffected,
  normalizeFolderAiSummaryCachePath,
} from "../../src/shared/folder-ai-summary-cache";
import {
  type SqliteDatabase,
  FOLDER_AI_SUMMARY_CACHE_MIGRATION_SQL,
  FOLDER_AI_SUMMARY_CACHE_SLOT_COLUMN,
  folderAiSummaryCacheRowIsComplete,
  folderAiSummaryCacheRowIsFresh,
  parseFolderAiSummaryCacheJson,
  pruneExpiredFolderAiSummaryCache,
  readFolderAiSummaryCacheRow,
  upsertFolderAiSummaryCacheRow,
} from "./folder-ai-summary-cache-row";

export { FOLDER_AI_SUMMARY_CACHE_MIGRATION_SQL };

export function readFolderAiSummaryCacheSnapshot(
  database: SqliteDatabase,
  folderPath: string,
  policy: FolderAiSummaryCachePolicy,
  nowMs: number,
): FolderAiSummaryCacheSnapshot | null {
  pruneExpiredFolderAiSummaryCache(database, policy, nowMs);
  const row = readFolderAiSummaryCacheRow(database, folderPath);
  if (!row || !folderAiSummaryCacheRowIsFresh(row, policy, nowMs) || !folderAiSummaryCacheRowIsComplete(row)) return null;
  const overview = parseFolderAiSummaryCacheJson<FolderAiSummaryOverviewReport>(row.overview_json);
  const treeScan = parseFolderAiSummaryCacheJson<FolderTreeScanSummary>(row.tree_scan_json);
  const coverageRecursive = parseFolderAiSummaryCacheJson<FolderAiCoverageReport>(row.coverage_recursive_json);
  const coverageDirect = parseFolderAiSummaryCacheJson<FolderAiCoverageReport>(row.coverage_direct_json);
  if (!overview || !treeScan || !coverageRecursive || !coverageDirect) return null;
  return {
    folderPath: row.folder_path,
    computedAtMs: row.computed_at_ms,
    fingerprint: row.fingerprint,
    overview,
    treeScan,
    coverageRecursive,
    coverageDirect,
  };
}

export function readFolderAiSummaryCacheSlot<T>(
  database: SqliteDatabase,
  folderPath: string,
  slot: FolderAiSummaryCacheSlot,
  policy: FolderAiSummaryCachePolicy,
  nowMs: number,
): T | null {
  pruneExpiredFolderAiSummaryCache(database, policy, nowMs);
  const row = readFolderAiSummaryCacheRow(database, folderPath);
  if (!row || !folderAiSummaryCacheRowIsFresh(row, policy, nowMs)) return null;
  return parseFolderAiSummaryCacheJson<T>(row[FOLDER_AI_SUMMARY_CACHE_SLOT_COLUMN[slot]] as string | null);
}

export function writeFolderAiSummaryCacheSlot<T>(
  database: SqliteDatabase,
  folderPath: string,
  slot: FolderAiSummaryCacheSlot,
  value: T,
  policy: FolderAiSummaryCachePolicy,
  nowMs: number,
): void {
  const key = normalizeFolderAiSummaryCachePath(folderPath);
  if (!key || policy.ttlHours <= 0) return;
  pruneExpiredFolderAiSummaryCache(database, policy, nowMs);
  const existing = readFolderAiSummaryCacheRow(database, key);
  if (existing && folderAiSummaryCacheRowIsFresh(existing, policy, nowMs) && folderAiSummaryCacheRowIsComplete(existing)) {
    return;
  }
  const payload = JSON.stringify(value);
  if (!existing || existing.fingerprint !== policy.fingerprint) {
    upsertFolderAiSummaryCacheRow(database, key, nowMs, policy.fingerprint, {
      overview: slot === "overview" ? payload : null,
      treeScan: slot === "treeScan" ? payload : null,
      coverageRecursive: slot === "coverageRecursive" ? payload : null,
      coverageDirect: slot === "coverageDirect" ? payload : null,
    });
    return;
  }
  const column = FOLDER_AI_SUMMARY_CACHE_SLOT_COLUMN[slot];
  database
    .prepare(`UPDATE folder_ai_summary_cache SET ${column} = ?, computed_at_ms = ? WHERE folder_path = ?`)
    .run(payload, nowMs, key);
}

export function saveFolderAiSummaryCacheSnapshot(
  database: SqliteDatabase,
  request: FolderAiSummaryCacheSaveRequest,
  fingerprint: string,
  nowMs: number,
): void {
  const key = normalizeFolderAiSummaryCachePath(request.folderPath);
  if (!key) return;
  upsertFolderAiSummaryCacheRow(database, key, nowMs, fingerprint, {
    overview: JSON.stringify(request.overview),
    treeScan: JSON.stringify(request.treeScan),
    coverageRecursive: JSON.stringify(request.coverageRecursive),
    coverageDirect: JSON.stringify(request.coverageDirect),
  });
}

export function invalidateFolderAiSummaryCache(database: SqliteDatabase, changedPaths: string[]): void {
  const paths = changedPaths.map((folderPath) => folderPath.trim()).filter((folderPath) => folderPath.length > 0);
  if (paths.length === 0) return;
  const rows = database.prepare("SELECT folder_path FROM folder_ai_summary_cache").all() as Array<{ folder_path: string }>;
  const remove = database.prepare("DELETE FROM folder_ai_summary_cache WHERE folder_path = ?");
  for (const row of rows) {
    if (paths.some((changedPath) => folderAiSummaryCachePathAffected(row.folder_path, changedPath))) {
      remove.run(row.folder_path);
    }
  }
}

/** Second call returns the stored slot. `bypassCache` computes again and does not write the slot. */
export async function resolveFolderAiSummaryCacheSlot<T>(args: {
  database: SqliteDatabase;
  policy: FolderAiSummaryCachePolicy;
  nowMs: number;
  folderPath: string;
  slot: FolderAiSummaryCacheSlot;
  bypassCache: boolean;
  eligible: boolean;
  compute: () => Promise<T> | T;
}): Promise<T> {
  if (args.eligible && !args.bypassCache && args.policy.ttlHours > 0) {
    const cached = readFolderAiSummaryCacheSlot<T>(args.database, args.folderPath, args.slot, args.policy, args.nowMs);
    if (cached !== null) return cached;
  }
  const value = await args.compute();
  if (args.eligible && !args.bypassCache && args.policy.ttlHours > 0) {
    writeFolderAiSummaryCacheSlot(args.database, args.folderPath, args.slot, value, args.policy, args.nowMs);
  }
  return value;
}
