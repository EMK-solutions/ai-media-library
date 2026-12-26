import type Database from "better-sqlite3";
import type { FolderScope } from "../lib/folder-scope";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { deleteLostRows, giveWay, refreshPerson, type DeletedRecords } from "./forget-folder-leftovers";
import {
  deleteFsObjects,
  deleteMediaItemsCascade,
  loadDependentRowIndex,
  type MediaItemTarget,
} from "./media-item-cascade";

type SQLiteDatabase = Database.Database;

const BATCH_SIZE = 50;

interface PathRow {
  id: string;
  source_path: string;
}

/**
 * The items to delete, of the whole library or of `ids`. An item with another active file outside the
 * scope is left out, because it still describes that file.
 */
export function readItemsInScope(
  db: SQLiteDatabase,
  scope: FolderScope,
  ids?: readonly string[],
): MediaItemTarget[] {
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

/**
 * Deletes the items in batches. The last one is a single item, and everything that needs no item is done
 * before it. So as soon as no item is left, the work is finished, also when the app crashes right then:
 * without items, nobody would offer to finish it.
 */
export async function deleteItems(
  db: SQLiteDatabase,
  scope: FolderScope,
  items: readonly MediaItemTarget[],
  deleted: DeletedRecords,
  onProgress: (progress: { deletedCount: number; totalCount: number }) => void,
): Promise<void> {
  const totalCount = deleted.itemIds.length + items.length;
  await giveWay();
  const index = loadDependentRowIndex(db, DEFAULT_LIBRARY_ID, new Set(items.map((item) => item.id)), {
    includePendingLog: true,
  });
  await giveWay();
  const lastId = findItemWithFewestPersons(db, items);
  const otherIds = items.map((item) => item.id).filter((id) => id !== lastId);

  const deleteBatch = (ids: readonly string[], isLast: boolean): void => {
    const { targets, result } = db
      .transaction(() => {
        const targets = readItemsInScope(db, scope, ids);
        deleteSecondFiles(db, scope, targets);
        const result = deleteMediaItemsCascade(db, DEFAULT_LIBRARY_ID, targets, index);
        if (isLast) result.affectedTagIds.forEach((tagId) => refreshPerson(db, tagId));
        return { targets, result };
      })
      .immediate();
    for (const target of targets) deleted.itemIds.push(target.id);
    for (const faceId of result.deletedFaceIds) deleted.faceIds.add(faceId);
    if (!isLast) for (const tagId of result.affectedTagIds) deleted.tagIds.add(tagId);
    onProgress({ deletedCount: deleted.itemIds.length, totalCount });
  };

  for (let offset = 0; offset < otherIds.length; offset += BATCH_SIZE) {
    await giveWay();
    deleteBatch(otherIds.slice(offset, offset + BATCH_SIZE), false);
  }
  await deleteLostRows(db, scope, deleted);
  deleteBatch([lastId], true);
}

/** The average face of each person in the last item is computed inside one transaction, so they should be few. */
function findItemWithFewestPersons(db: SQLiteDatabase, items: readonly MediaItemTarget[]): string {
  const rows = db
    .prepare(
      `SELECT media_item_id AS id, COUNT(DISTINCT tag_id) AS cnt FROM media_face_instances
       WHERE library_id = ? AND tag_id IS NOT NULL GROUP BY media_item_id`,
    )
    .all(DEFAULT_LIBRARY_ID) as Array<{ id: string; cnt: number }>;
  const personCounts = new Map(rows.map((row) => [row.id, row.cnt]));
  const countOf = (item: MediaItemTarget): number => personCounts.get(item.id) ?? 0;
  return items.reduce((best, item) => (countOf(item) <= countOf(best) ? item : best)).id;
}

/** File identities of further paths of the items. The cascade knows only the first path of each item. */
function deleteSecondFiles(db: SQLiteDatabase, scope: FolderScope, targets: readonly MediaItemTarget[]): void {
  const rows = db
    .prepare(
      `SELECT source_path AS path FROM media_item_sources source
       WHERE media_item_id IN (${targets.map(() => "?").join(", ")})
         AND NOT EXISTS (SELECT 1 FROM media_items item
                         WHERE item.library_id = source.library_id AND item.source_path = source.source_path)`,
    )
    .all(...targets.map((target) => target.id)) as Array<{ path: string }>;
  const paths = rows.map((row) => row.path).filter((path) => scope.contains(path));
  if (paths.length > 0) deleteFsObjects(db, DEFAULT_LIBRARY_ID, paths);
}
