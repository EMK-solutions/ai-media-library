import type Database from "better-sqlite3";
import type { FolderScope } from "../lib/folder-scope";
import { getDesktopDatabase } from "./client";
import { invalidateFolderAiSummaryCache } from "./folder-ai-summary-cache";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { deleteLeftovers, giveWay, type DeletedRecords } from "./forget-folder-leftovers";
import { deleteMediaItemsCascade, loadDependentRowIndex, type MediaItemTarget } from "./media-item-cascade";

type SQLiteDatabase = Database.Database;

const BATCH_SIZE = 50;
const MAX_ROUNDS = 3;

export type ForgetFolderOutcome =
  | { status: "done"; itemCount: number; deletedFaceIds: Set<string> }
  | { status: "work-not-stopped" | "incomplete" };

export interface ForgetFolderOptions {
  /** Stops running work. False ends the deletion. */
  beforeRound: () => Promise<boolean>;
  onProgress: (progress: { deletedCount: number; totalCount: number }) => void;
}

interface PathRow {
  id: string;
  source_path: string;
}

/** Items that the deletion would remove. */
export function countFolderRecords(scope: FolderScope): number {
  return readItemsInScope(getDesktopDatabase(), scope).length;
}

/**
 * Deletes everything the library knows about the files in `scope`, in small transactions with a pause
 * after each. Every transaction is complete in itself, so after a crash a second call finishes the work.
 * It never touches a file. Database errors are thrown.
 */
export async function forgetFolderRecords(
  folderPath: string,
  scope: FolderScope,
  options: ForgetFolderOptions,
): Promise<ForgetFolderOutcome> {
  const deleted: DeletedRecords = { itemIds: [], faceIds: new Set(), tagIds: new Set() };
  // A kept folder covers all of it.
  if (!scope.contains(folderPath)) {
    return { status: "done", itemCount: 0, deletedFaceIds: deleted.faceIds };
  }
  const db = getDesktopDatabase();
  for (let round = 1; ; round += 1) {
    if (!(await options.beforeRound())) {
      return { status: "work-not-stopped" };
    }
    // No `await` until the items are read, so that no work can start in between.
    // The folder rows go first: a folder must never look scanned while its items are missing.
    deleteFolderRows(db, folderPath, scope);
    const items = readItemsInScope(db, scope);
    if (items.length === 0) break;
    if (round > MAX_ROUNDS) {
      return { status: "incomplete" };
    }
    await deleteItems(db, scope, items, deleted, options.onProgress);
  }
  await deleteLeftovers(db, scope, deleted);
  return countFolderRecords(scope) > 0
    ? { status: "incomplete" }
    : { status: "done", itemCount: deleted.itemIds.length, deletedFaceIds: deleted.faceIds };
}

async function deleteItems(
  db: SQLiteDatabase,
  scope: FolderScope,
  items: readonly MediaItemTarget[],
  deleted: DeletedRecords,
  onProgress: ForgetFolderOptions["onProgress"],
): Promise<void> {
  const totalCount = deleted.itemIds.length + items.length;
  await giveWay();
  const index = loadDependentRowIndex(db, DEFAULT_LIBRARY_ID, new Set(items.map((item) => item.id)), {
    includePendingLog: true,
  });
  for (let offset = 0; offset < items.length; offset += BATCH_SIZE) {
    await giveWay();
    const ids = items.slice(offset, offset + BATCH_SIZE).map((item) => item.id);
    const batch = db
      .transaction(() => {
        // Read again: since the first look an item can be gone, moved, or have a second file elsewhere.
        const targets = readItemsInScope(db, scope, ids);
        return { targets, result: deleteMediaItemsCascade(db, DEFAULT_LIBRARY_ID, targets, index) };
      })
      .immediate();
    for (const target of batch.targets) deleted.itemIds.push(target.id);
    for (const faceId of batch.result.deletedFaceIds) deleted.faceIds.add(faceId);
    for (const tagId of batch.result.affectedTagIds) deleted.tagIds.add(tagId);
    onProgress({ deletedCount: deleted.itemIds.length, totalCount });
  }
}

/**
 * The items to delete, of the whole library or of `ids`. An item with another active file outside the
 * scope is left out, because it still describes that file.
 */
function readItemsInScope(db: SQLiteDatabase, scope: FolderScope, ids?: readonly string[]): MediaItemTarget[] {
  // The plus keeps SQLite on the ID instead of reading the whole library.
  const filter = (column: string): string =>
    ids ? `+library_id = ? AND ${column} IN (${ids.map(() => "?").join(", ")})` : "library_id = ?";
  const read = (sql: string): PathRow[] => db.prepare(sql).all(DEFAULT_LIBRARY_ID, ...(ids ?? [])) as PathRow[];

  const targets = new Map<string, MediaItemTarget>();
  for (const row of read(`SELECT id, source_path FROM media_items WHERE ${filter("id")}`)) {
    if (scope.contains(row.source_path)) {
      targets.set(row.id, { id: row.id, sourcePath: row.source_path });
    }
  }
  if (targets.size === 0) return [];
  const sources = read(
    `SELECT media_item_id AS id, source_path FROM media_item_sources
     WHERE ${filter("media_item_id")} AND status = 'active'`,
  );
  for (const row of sources) {
    if (targets.has(row.id) && !scope.contains(row.source_path)) {
      targets.delete(row.id);
    }
  }
  return [...targets.values()];
}

/** This is the one list of tables with rows of a folder. A new table of that kind belongs here. */
function deleteFolderRows(db: SQLiteDatabase, folderPath: string, scope: FolderScope): void {
  db.transaction(() => {
    for (const table of ["folder_analysis_status", "folder_quick_scan_snapshot"]) {
      const rows = db
        .prepare(`SELECT folder_path FROM ${table} WHERE library_id = ?`)
        .all(DEFAULT_LIBRARY_ID) as Array<{ folder_path: string }>;
      const remove = db.prepare(`DELETE FROM ${table} WHERE library_id = ? AND folder_path = ?`);
      for (const row of rows) {
        if (scope.contains(row.folder_path)) remove.run(DEFAULT_LIBRARY_ID, row.folder_path);
      }
    }
    // Also drops the summaries of parent folders, because they counted these files.
    invalidateFolderAiSummaryCache(db, [folderPath]);
  }).immediate();
}
