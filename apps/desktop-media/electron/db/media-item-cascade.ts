import type Database from "better-sqlite3";
import { refreshDuplicateGrouping } from "./file-identity";
import { deleteFaceRowsOfItems } from "./media-item-cascade-faces";

type SQLiteDatabase = Database.Database;

export interface MediaItemTarget {
  id: string;
  sourcePath: string;
}

/** Rows of tables without an index on the item ID, found once for many batches. */
export interface DependentRowIndex {
  ftsRowIds: Map<string, number[]>;
  /** Empty when the log is kept. */
  pendingLogRowIds: Map<string, number[]>;
}

export interface MediaItemCascadeResult {
  faceInstances: number;
  embeddings: number;
  albumItems: number;
  itemTags: number;
  sources: number;
  fsObjects: number;
  mediaItems: number;
  deletedFaceIds: string[];
  /** Persons of the deleted faces. */
  affectedTagIds: string[];
}

export function loadDependentRowIndex(
  db: SQLiteDatabase,
  libraryId: string,
  itemIds: ReadonlySet<string>,
  options: { includePendingLog: boolean },
): DependentRowIndex {
  const collect = (sql: string): Map<string, number[]> => {
    const rowIds = new Map<string, number[]>();
    if (itemIds.size === 0) return rowIds;
    const rows = db.prepare(sql).iterate(libraryId) as IterableIterator<{ row_id: number; item_id: string }>;
    for (const row of rows) {
      if (!itemIds.has(row.item_id)) continue;
      const known = rowIds.get(row.item_id);
      if (known) known.push(row.row_id);
      else rowIds.set(row.item_id, [row.row_id]);
    }
    return rowIds;
  };
  return {
    ftsRowIds: collect(
      `SELECT rowid AS row_id, media_item_id AS item_id FROM media_items_fts WHERE library_id = ?`,
    ),
    pendingLogRowIds: options.includePendingLog
      ? collect(
          `SELECT rowid AS row_id, media_id AS item_id FROM sync_operation_log
           WHERE library_id = ? AND sync_status = 'pending' AND media_id IS NOT NULL`,
        )
      : new Map(),
  };
}

/**
 * Deletes the items and everything that depends on them. Call it inside a transaction, with at most 400 items.
 *
 * This is the one list of tables with rows of a media item. A new table of that kind belongs here.
 * Albums stay and only lose the cover. Person centroids are not computed again: see `affectedTagIds`.
 */
export function deleteMediaItemsCascade(
  db: SQLiteDatabase,
  libraryId: string,
  targets: readonly MediaItemTarget[],
  index: DependentRowIndex,
): MediaItemCascadeResult {
  if (targets.length === 0) {
    return {
      faceInstances: 0,
      embeddings: 0,
      albumItems: 0,
      itemTags: 0,
      sources: 0,
      fsObjects: 0,
      mediaItems: 0,
      deletedFaceIds: [],
      affectedTagIds: [],
    };
  }
  const itemIds = targets.map((target) => target.id);
  const ids = itemIds.map(() => "?").join(", ");
  const run = (sql: string): number => db.prepare(sql).run(libraryId, ...itemIds).changes;

  const faces = deleteFaceRowsOfItems(db, libraryId, itemIds);
  const embeddings = run(`DELETE FROM media_embeddings WHERE library_id = ? AND media_item_id IN (${ids})`);
  run(`DELETE FROM media_speech_chunks WHERE library_id = ? AND media_item_id IN (${ids})`);
  const albumItems = run(`DELETE FROM media_album_items WHERE library_id = ? AND media_item_id IN (${ids})`);
  run(
    `UPDATE media_albums SET cover_media_item_id = NULL
     WHERE library_id = ? AND cover_media_item_id IN (${ids})`,
  );
  // Without the library: with it, SQLite reads all rows of the library instead of using the item ID.
  const itemTags = db
    .prepare(`DELETE FROM media_item_tags WHERE media_item_id IN (${ids})`)
    .run(...itemIds).changes;
  const sources = db
    .prepare(`DELETE FROM media_item_sources WHERE media_item_id IN (${ids})`)
    .run(...itemIds).changes;
  const fsObjects = deleteFsObjects(
    db,
    libraryId,
    targets.map((target) => target.sourcePath),
  );
  deleteIndexedRows(db, itemIds, index);
  // The plus keeps SQLite on the ID, for the same reason.
  const mediaItems = run(`DELETE FROM media_items WHERE +library_id = ? AND id IN (${ids})`);

  return {
    faceInstances: faces.deletedFaceIds.length,
    embeddings,
    albumItems,
    itemTags,
    sources,
    fsObjects,
    mediaItems,
    ...faces,
  };
}

/** Deletes the file identities and dissolves duplicate groups that have fewer than two files left. */
export function deleteFsObjects(
  db: SQLiteDatabase,
  libraryId: string,
  sourcePaths: readonly string[],
): number {
  const paths = sourcePaths.map(() => "?").join(", ");
  const grouped = db
    .prepare(
      `SELECT DISTINCT strong_hash FROM fs_objects
       WHERE library_id = ? AND current_path IN (${paths})
         AND duplicate_group_id IS NOT NULL AND strong_hash IS NOT NULL`,
    )
    .all(libraryId, ...sourcePaths) as Array<{ strong_hash: string }>;
  const deleted = db
    .prepare(`DELETE FROM fs_objects WHERE library_id = ? AND current_path IN (${paths})`)
    .run(libraryId, ...sourcePaths).changes;

  const findGroup = db.prepare(
    `SELECT 1 FROM fs_objects WHERE +library_id = ? AND strong_hash = ? AND duplicate_group_id = ? LIMIT 1`,
  );
  const leaveGroup = db.prepare(
    `UPDATE media_items SET duplicate_group_id = NULL WHERE library_id = ? AND duplicate_group_id = ?`,
  );
  for (const { strong_hash: strongHash } of grouped) {
    refreshDuplicateGrouping(strongHash, libraryId);
    const groupId = `dup:${strongHash}`;
    if (findGroup.get(libraryId, strongHash, groupId) === undefined) {
      leaveGroup.run(libraryId, groupId);
    }
  }
  return deleted;
}

/**
 * The item ID is checked beside the rowid, because SQLite can give a freed rowid to another item
 * after the index was read.
 */
function deleteIndexedRows(db: SQLiteDatabase, itemIds: readonly string[], index: DependentRowIndex): void {
  const deleteFtsRow = db.prepare(`DELETE FROM media_items_fts WHERE rowid = ? AND media_item_id = ?`);
  const deleteLogRow = db.prepare(
    `DELETE FROM sync_operation_log WHERE rowid = ? AND media_id = ? AND sync_status = 'pending'`,
  );
  for (const itemId of itemIds) {
    for (const rowId of index.ftsRowIds.get(itemId) ?? []) deleteFtsRow.run(rowId, itemId);
    for (const rowId of index.pendingLogRowIds.get(itemId) ?? []) deleteLogRow.run(rowId, itemId);
  }
}
