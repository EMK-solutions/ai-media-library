import type Database from "better-sqlite3";
import type { FolderScope } from "../lib/folder-scope";
import { getPersonCentroid, recomputeAndStoreCentroid, SQL_FI_EMBEDDING_USABLE } from "./face-embeddings";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { deleteFsObjects, deleteMediaItemsCascade, loadDependentRowIndex } from "./media-item-cascade";

type SQLiteDatabase = Database.Database;

const BATCH_SIZE = 400;

/** What the batches of `forgetFolderRecords` have deleted so far. */
export interface DeletedRecords {
  itemIds: string[];
  faceIds: Set<string>;
  /** Persons of the deleted faces that were not computed again yet. */
  tagIds: Set<string>;
}

/** Lets the window, the IPC calls and the timers run between two transactions. */
export function giveWay(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/**
 * Everything that is left to delete or to correct and needs no item: lost paths, and the persons of the
 * faces deleted so far. Each part starts with a read of whole tables, so the pauses keep them from adding up.
 */
export async function deleteLostRows(
  db: SQLiteDatabase,
  scope: FolderScope,
  deleted: DeletedRecords,
): Promise<void> {
  await giveWay();
  await deletePathsWithoutItem(db, scope);
  await giveWay();
  await refreshPersons(db, deleted.tagIds);
  deleted.tagIds.clear();
  await giveWay();
}

/** File identities and sources in scope that belong to no item in scope. */
async function deletePathsWithoutItem(db: SQLiteDatabase, scope: FolderScope): Promise<void> {
  const rows = db
    .prepare(
      `SELECT current_path AS path FROM fs_objects WHERE library_id = ?
       UNION SELECT source_path FROM media_item_sources WHERE library_id = ?`,
    )
    .all(DEFAULT_LIBRARY_ID, DEFAULT_LIBRARY_ID) as Array<{ path: string }>;
  const paths = rows.map((row) => row.path).filter((path) => scope.contains(path));

  await runInBatches(db, paths, (batch) => {
    const marks = batch.map(() => "?").join(", ");
    const owners = db
      .prepare(
        `SELECT source_path AS path, source_path AS item_path FROM media_items
         WHERE library_id = ? AND source_path IN (${marks})
         UNION ALL
         SELECT source.source_path, item.source_path
         FROM media_item_sources source JOIN media_items item ON item.id = source.media_item_id
         WHERE source.library_id = ? AND source.source_path IN (${marks})`,
      )
      .all(DEFAULT_LIBRARY_ID, ...batch, DEFAULT_LIBRARY_ID, ...batch) as Array<{ path: string; item_path: string }>;
    // An item in scope that is still there was kept for its other file, or is new. It stays whole.
    const used = new Set(owners.filter((row) => scope.contains(row.item_path)).map((row) => row.path));
    const unused = batch.filter((path) => !used.has(path));
    db.prepare(
      `DELETE FROM media_item_sources
       WHERE library_id = ? AND source_path IN (${unused.map(() => "?").join(", ")})`,
    ).run(DEFAULT_LIBRARY_ID, ...unused);
    deleteFsObjects(db, DEFAULT_LIBRARY_ID, unused);
  });
}

/** Rows that other code wrote for the deleted items after their batch or after the row index was read. */
export async function deleteLateRows(db: SQLiteDatabase, deleted: DeletedRecords): Promise<void> {
  await giveWay();
  const index = loadDependentRowIndex(db, DEFAULT_LIBRARY_ID, new Set(deleted.itemIds), {
    includePendingLog: true,
  });
  await runInBatches(db, deleted.itemIds, (ids) => {
    const existing = db
      .prepare(`SELECT id FROM media_items WHERE id IN (${ids.map(() => "?").join(", ")})`)
      .all(...ids) as Array<{ id: string }>;
    const existingIds = new Set(existing.map((row) => row.id));
    // No path: the file identities are done above, and the path can belong to a new item by now.
    const targets = ids.filter((id) => !existingIds.has(id)).map((id) => ({ id, sourcePath: "" }));
    const result = deleteMediaItemsCascade(db, DEFAULT_LIBRARY_ID, targets, index);
    return () => {
      for (const faceId of result.deletedFaceIds) deleted.faceIds.add(faceId);
      for (const tagId of result.affectedTagIds) deleted.tagIds.add(tagId);
    };
  });
}

/**
 * Computes the average face of the persons again. The second group are persons whose faces went before
 * a crash, or whose stored number was already wrong.
 */
async function refreshPersons(db: SQLiteDatabase, affectedTagIds: ReadonlySet<string>): Promise<void> {
  const outdated = db
    .prepare(
      `SELECT pc.tag_id FROM person_centroids pc
       WHERE pc.library_id = ? AND pc.sample_count <> (
         SELECT COUNT(*) FROM media_face_instances fi
         WHERE fi.library_id = pc.library_id AND fi.tag_id = pc.tag_id AND ${SQL_FI_EMBEDDING_USABLE}
       )`,
    )
    .all(DEFAULT_LIBRARY_ID) as Array<{ tag_id: string }>;
  const tagIds = new Set([...affectedTagIds, ...outdated.map((row) => row.tag_id)]);

  for (const tagId of tagIds) {
    await giveWay();
    db.transaction(() => refreshPerson(db, tagId)).immediate();
  }
}

/** Call it inside a transaction: without a centroid, a second run would not find the suggestions of this person. */
export function refreshPerson(db: SQLiteDatabase, tagId: string): void {
  const centroid = getPersonCentroid(tagId);
  if (!centroid) return;
  recomputeAndStoreCentroid(tagId, centroid.model, centroid.dimension, DEFAULT_LIBRARY_ID);
  if (getPersonCentroid(tagId) === null) {
    db.prepare(`DELETE FROM media_item_person_suggestions WHERE library_id = ? AND tag_id = ?`).run(
      DEFAULT_LIBRARY_ID,
      tagId,
    );
  }
}

/** `runBatch` can give a function that runs after its transaction is saved. */
async function runInBatches<T>(
  db: SQLiteDatabase,
  values: readonly T[],
  runBatch: (batch: readonly T[]) => (() => void) | void,
): Promise<void> {
  for (let offset = 0; offset < values.length; offset += BATCH_SIZE) {
    await giveWay();
    const batch = values.slice(offset, offset + BATCH_SIZE);
    const onSaved = db.transaction(() => runBatch(batch)).immediate();
    onSaved?.();
  }
}
