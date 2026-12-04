import type Database from "better-sqlite3";
import type { FolderAiSummaryCacheSlot } from "../../src/shared/folder-ai-summary-cache";
import {
  type FolderAiSummaryCachePolicy,
  isFolderAiSummaryCacheFresh,
  normalizeFolderAiSummaryCachePath,
} from "../../src/shared/folder-ai-summary-cache";

export const FOLDER_AI_SUMMARY_CACHE_MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS folder_ai_summary_cache (
  folder_path TEXT PRIMARY KEY,
  computed_at_ms INTEGER NOT NULL,
  fingerprint TEXT NOT NULL,
  overview_json TEXT,
  tree_scan_json TEXT,
  coverage_recursive_json TEXT,
  coverage_direct_json TEXT
);
`;

export type SqliteDatabase = Database.Database;

export interface FolderAiSummaryCacheRow {
  folder_path: string;
  computed_at_ms: number;
  fingerprint: string;
  overview_json: string | null;
  tree_scan_json: string | null;
  coverage_recursive_json: string | null;
  coverage_direct_json: string | null;
}

export const FOLDER_AI_SUMMARY_CACHE_SLOT_COLUMN: Record<
  FolderAiSummaryCacheSlot,
  keyof FolderAiSummaryCacheRow
> = {
  overview: "overview_json",
  treeScan: "tree_scan_json",
  coverageRecursive: "coverage_recursive_json",
  coverageDirect: "coverage_direct_json",
};

const UPSERT_SQL = `
INSERT INTO folder_ai_summary_cache (
  folder_path, computed_at_ms, fingerprint, overview_json, tree_scan_json,
  coverage_recursive_json, coverage_direct_json
) VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(folder_path) DO UPDATE SET
  computed_at_ms = excluded.computed_at_ms,
  fingerprint = excluded.fingerprint,
  overview_json = excluded.overview_json,
  tree_scan_json = excluded.tree_scan_json,
  coverage_recursive_json = excluded.coverage_recursive_json,
  coverage_direct_json = excluded.coverage_direct_json
`;

export function pruneExpiredFolderAiSummaryCache(
  database: SqliteDatabase,
  policy: FolderAiSummaryCachePolicy,
  nowMs: number,
): void {
  if (policy.ttlHours <= 0) return;
  const cutoff = nowMs - policy.ttlHours * 60 * 60 * 1000;
  database.prepare("DELETE FROM folder_ai_summary_cache WHERE computed_at_ms <= ?").run(cutoff);
}

export function readFolderAiSummaryCacheRow(
  database: SqliteDatabase,
  folderPath: string,
): FolderAiSummaryCacheRow | null {
  const key = normalizeFolderAiSummaryCachePath(folderPath);
  if (!key) return null;
  const row = database
    .prepare(
      `SELECT folder_path, computed_at_ms, fingerprint, overview_json, tree_scan_json,
              coverage_recursive_json, coverage_direct_json
       FROM folder_ai_summary_cache WHERE folder_path = ?`,
    )
    .get(key) as FolderAiSummaryCacheRow | undefined;
  return row ?? null;
}

export function folderAiSummaryCacheRowIsFresh(
  row: FolderAiSummaryCacheRow,
  policy: FolderAiSummaryCachePolicy,
  nowMs: number,
): boolean {
  return row.fingerprint === policy.fingerprint && isFolderAiSummaryCacheFresh(row.computed_at_ms, policy.ttlHours, nowMs);
}

export function folderAiSummaryCacheRowIsComplete(row: FolderAiSummaryCacheRow): boolean {
  return Boolean(row.overview_json && row.tree_scan_json && row.coverage_recursive_json && row.coverage_direct_json);
}

export function parseFolderAiSummaryCacheJson<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export function upsertFolderAiSummaryCacheRow(
  database: SqliteDatabase,
  key: string,
  nowMs: number,
  fingerprint: string,
  columns: {
    overview: string | null;
    treeScan: string | null;
    coverageRecursive: string | null;
    coverageDirect: string | null;
  },
): void {
  database
    .prepare(UPSERT_SQL)
    .run(key, nowMs, fingerprint, columns.overview, columns.treeScan, columns.coverageRecursive, columns.coverageDirect);
}
