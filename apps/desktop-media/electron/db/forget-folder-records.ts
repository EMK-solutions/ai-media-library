import type Database from "better-sqlite3";
import type { FolderScope } from "../lib/folder-scope";
import { getDesktopDatabase } from "./client";
import { invalidateFolderAiSummaryCache } from "./folder-ai-summary-cache";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { deleteItems, readItemsInScope } from "./forget-folder-items";
import { deleteLateRows, deleteLostRows, type DeletedRecords } from "./forget-folder-leftovers";

type SQLiteDatabase = Database.Database;

const MAX_ROUNDS = 3;

/** What was deleted is given for every end, because finished transactions stay. */
export type ForgetFolderOutcome = { itemCount: number; deletedFaceIds: Set<string> } & (
  | { status: "done" | "work-not-stopped" | "incomplete" }
  | { status: "failed"; error: unknown }
);

export interface ForgetFolderOptions {
  /** Stops running work. False ends the deletion. */
  beforeRound: () => Promise<boolean>;
  onProgress: (progress: { deletedCount: number; totalCount: number }) => void;
}

/** Items that the deletion would remove. After a crash or an error, 0 means that nothing is left to do. */
export function countFolderRecords(scope: FolderScope): number {
  return readItemsInScope(getDesktopDatabase(), scope).length;
}

/**
 * Deletes everything the library knows about the files in `scope`, in small transactions with a pause
 * after each. Every transaction is complete in itself, so after a crash a second call finishes the work.
 * It never touches a file and never rejects.
 */
export async function forgetFolderRecords(
  folderPath: string,
  scope: FolderScope,
  options: ForgetFolderOptions,
): Promise<ForgetFolderOutcome> {
  const deleted: DeletedRecords = { itemIds: [], faceIds: new Set(), tagIds: new Set() };
  const counts = (): { itemCount: number; deletedFaceIds: Set<string> } => ({
    itemCount: deleted.itemIds.length,
    deletedFaceIds: deleted.faceIds,
  });
  try {
    // Otherwise a kept folder covers all of it.
    const status = scope.contains(folderPath) ? await runRounds(folderPath, scope, options, deleted) : "done";
    return { status, ...counts() };
  } catch (error) {
    return { status: "failed", error, ...counts() };
  }
}

async function runRounds(
  folderPath: string,
  scope: FolderScope,
  options: ForgetFolderOptions,
  deleted: DeletedRecords,
): Promise<"done" | "work-not-stopped" | "incomplete"> {
  const db = getDesktopDatabase();
  let rounds = 0;
  let areLeftoversDone = false;
  for (;;) {
    if (!(await options.beforeRound())) {
      return "work-not-stopped";
    }
    // No `await` until the items are read, so that no work can start in between.
    // The folder rows go first: a folder must never look scanned while its items are missing.
    deleteFolderRows(db, folderPath, scope);
    const items = readItemsInScope(db, scope);
    if (items.length > 0) {
      if (rounds === MAX_ROUNDS) return "incomplete";
      rounds += 1;
      areLeftoversDone = false;
      await deleteItems(db, scope, items, deleted, options.onProgress);
    } else if (!areLeftoversDone) {
      await deleteLateRows(db, deleted);
      await deleteLostRows(db, scope, deleted);
      areLeftoversDone = true;
    } else {
      return "done";
    }
  }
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
