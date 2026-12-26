import type Database from "better-sqlite3";

type SQLiteDatabase = Database.Database;

export interface FaceCascadeResult {
  deletedFaceIds: string[];
  /** Persons of the deleted faces. */
  affectedTagIds: string[];
}

interface FaceClusterRow {
  id: string;
  representative_face_id: string | null;
}

/**
 * Deletes the faces, face tracks and person suggestions of the items, and corrects the face groups and
 * the cached counts that included them. Person centroids are left to the caller.
 * Part of `deleteMediaItemsCascade`: call it inside its transaction.
 */
export function deleteFaceRowsOfItems(
  db: SQLiteDatabase,
  libraryId: string,
  itemIds: readonly string[],
): FaceCascadeResult {
  const ids = itemIds.map(() => "?").join(", ");
  const faces = db
    .prepare(`SELECT id, tag_id FROM media_face_instances WHERE library_id = ? AND media_item_id IN (${ids})`)
    .all(libraryId, ...itemIds) as Array<{ id: string; tag_id: string | null }>;
  // Both read rows that are deleted below.
  const clusters = findClustersOfItems(db, libraryId, itemIds, ids);
  lowerSimilarFaceCounts(db, libraryId, itemIds, ids);

  db.prepare(
    `DELETE FROM media_face_track_samples
     WHERE track_id IN (SELECT id FROM media_face_tracks WHERE library_id = ? AND media_item_id IN (${ids}))`,
  ).run(libraryId, ...itemIds);
  for (const table of ["media_face_tracks", "media_item_person_suggestions", "media_face_instances"]) {
    db.prepare(`DELETE FROM ${table} WHERE library_id = ? AND media_item_id IN (${ids})`).run(
      libraryId,
      ...itemIds,
    );
  }
  refreshClusters(db, libraryId, clusters);

  const tagIds = faces.map((face) => face.tag_id).filter((tagId): tagId is string => tagId !== null);
  return { deletedFaceIds: faces.map((face) => face.id), affectedTagIds: [...new Set(tagIds)] };
}

/**
 * Unmerged groups that contain a face of the items, or show one as their picture. The second case is
 * separate, because a face that got a name leaves its group but stays the picture.
 */
function findClustersOfItems(
  db: SQLiteDatabase,
  libraryId: string,
  itemIds: readonly string[],
  ids: string,
): FaceClusterRow[] {
  return db
    .prepare(
      `SELECT id, representative_face_id
       FROM face_clusters
       WHERE library_id = ? AND merged_into_tag_id IS NULL
         AND (
           id IN (SELECT cluster_id FROM media_face_instances
                  WHERE library_id = ? AND media_item_id IN (${ids}))
           OR representative_face_id IN (SELECT id FROM media_face_instances
                                         WHERE library_id = ? AND media_item_id IN (${ids}))
         )`,
    )
    .all(libraryId, libraryId, ...itemIds, libraryId, ...itemIds) as FaceClusterRow[];
}

function lowerSimilarFaceCounts(
  db: SQLiteDatabase,
  libraryId: string,
  itemIds: readonly string[],
  ids: string,
): void {
  const suggestions = db
    .prepare(
      `SELECT tag_id, COUNT(*) AS cnt
       FROM media_item_person_suggestions
       WHERE library_id = ? AND media_item_id IN (${ids})
       GROUP BY tag_id`,
    )
    .all(libraryId, ...itemIds) as Array<{ tag_id: string; cnt: number }>;
  // A count that was never computed is NULL and stays NULL.
  const lower = db.prepare(
    `UPDATE person_centroids
     SET similar_untagged_face_count = MAX(0, similar_untagged_face_count - ?)
     WHERE tag_id = ? AND library_id = ?`,
  );
  for (const row of suggestions) {
    lower.run(row.cnt, row.tag_id, libraryId);
  }
}

function refreshClusters(db: SQLiteDatabase, libraryId: string, clusters: readonly FaceClusterRow[]): void {
  const countFaces = db.prepare(
    `SELECT COUNT(*) AS cnt FROM media_face_instances WHERE library_id = ? AND cluster_id = ?`,
  );
  const findFace = db.prepare(`SELECT id FROM media_face_instances WHERE id = ?`);
  const findBestFace = db.prepare(
    `SELECT id FROM media_face_instances
     WHERE library_id = ? AND cluster_id = ?
     ORDER BY tag_id IS NOT NULL, confidence DESC, id
     LIMIT 1`,
  );
  const deleteCluster = db.prepare(`DELETE FROM face_clusters WHERE id = ? AND library_id = ?`);
  const updateCluster = db.prepare(
    `UPDATE face_clusters
     SET member_count = ?, representative_face_id = ?, updated_at = ?
     WHERE id = ? AND library_id = ?`,
  );
  const now = new Date().toISOString();

  for (const cluster of clusters) {
    const { cnt } = countFaces.get(libraryId, cluster.id) as { cnt: number };
    if (cnt === 0) {
      deleteCluster.run(cluster.id, libraryId);
      continue;
    }
    const current = cluster.representative_face_id;
    const representative =
      current !== null && findFace.get(current) !== undefined
        ? current
        : (findBestFace.get(libraryId, cluster.id) as { id: string }).id;
    updateCluster.run(cnt, representative, now, cluster.id, libraryId);
  }
}
