import path from "node:path";
import type Database from "better-sqlite3";

type SQLiteDatabase = Database.Database;

const LIBRARY_ID = "local-default";
const NOW = "2026-01-01T00:00:00.000Z";
const VECTOR = JSON.stringify([1, 0, 0]);

export interface FullMediaItemOptions {
  /** Must not be part of another ID, because tests look for it in all rows. */
  id: string;
  sourcePath: string;
  /** A word for the search index. Default: `word<id>`, letters and digits only. */
  searchWord?: string;
  /** Items with the same hash are duplicates. Default: a hash of its own, without a group. */
  strongHash?: string;
  /** Shared between items when given twice. Default: one of its own, named after `suffix`. */
  personId?: string;
  clusterId?: string;
  albumId?: string;
  /** Part of the names of the person, group and album of this item. Default: the ID without "item-". */
  suffix?: string;
}

/** Inserts one row. The keys are the columns. */
export function insertTestRow(db: SQLiteDatabase, table: string, row: Record<string, unknown>, orIgnore = false): void {
  const columns = Object.keys(row);
  db.prepare(
    `INSERT ${orIgnore ? "OR IGNORE " : ""}INTO ${table} (${columns.join(", ")})
     VALUES (${columns.map(() => "?").join(", ")})`,
  ).run(...Object.values(row));
}

/**
 * Fills every table that can hold something about a media item, its folder, or the person, face group and
 * album it belongs to. The first face belongs to the person, the second one is untagged and in the group.
 */
export function insertFullMediaItem(db: SQLiteDatabase, options: FullMediaItemOptions): void {
  const { id, sourcePath } = options;
  const suffix = options.suffix ?? id.replace(/^item-/, "");
  const personId = options.personId ?? `person-${suffix}`;
  const clusterId = options.clusterId ?? `cluster-${suffix}`;
  const albumId = options.albumId ?? `album-${suffix}`;
  const strongHash = options.strongHash ?? `hash-${id}`;
  const times = { created_at: NOW, updated_at: NOW };
  const owned = { library_id: LIBRARY_ID, media_item_id: id };
  const pathModule = sourcePath.startsWith("/") ? path.posix : path.win32;

  insertTestRow(db, "media_items", {
    id,
    library_id: LIBRARY_ID,
    source_path: sourcePath,
    filename: pathModule.basename(sourcePath),
    content_hash: strongHash,
    star_rating: 4,
    ...times,
  });
  insertTestRow(db, "media_item_sources", { id: `${id}-source`, ...owned, source_path: sourcePath, is_primary: 1, ...times });
  insertTestRow(db, "fs_objects", {
    id: `${id}-fs`,
    library_id: LIBRARY_ID,
    current_path: sourcePath,
    strong_hash: strongHash,
    last_seen_at: NOW,
    ...times,
  });
  groupDuplicates(db, strongHash);

  insertTestRow(db, "media_items_fts", {
    ...owned,
    title: options.searchWord ?? `word${id.replace(/[^a-z0-9]/gi, "")}`,
    description: "beach",
    location: "",
    category: "",
    rating_tokens: "file_rating_4",
  });
  insertTestRow(db, "media_embeddings", {
    id: `${id}-embedding`,
    ...owned,
    embedding_type: "image",
    model_version: "test",
    dimension: 3,
    vector_json: VECTOR,
    ...times,
  });
  insertTestRow(db, "media_speech_chunks", {
    id: `${id}-chunk`,
    ...owned,
    part: "transcript",
    chunk_index: 0,
    text: "hello",
    vector_json: VECTOR,
    model_version: "test",
    ...times,
  });

  insertPersonAndCluster(db, personId, clusterId);
  const face = { ...owned, source: "auto", confidence: 0.9, embedding_json: VECTOR, embedding_model: "test", embedding_dimension: 3, embedding_status: "ready", face_track_id: `${id}-track`, ...times };
  insertTestRow(db, "media_face_instances", { id: `${id}-face-named`, ...face, tag_id: personId });
  insertTestRow(db, "media_face_instances", { id: `${id}-face-grouped`, ...face, cluster_id: clusterId });
  insertTestRow(db, "media_face_tracks", {
    id: `${id}-track`,
    ...owned,
    track_index: 0,
    sample_count: 1,
    start_time_ms: 0,
    end_time_ms: 100,
    primary_face_instance_id: `${id}-face-named`,
    ...times,
  });
  insertTestRow(db, "media_face_track_samples", {
    id: `${id}-sample`,
    library_id: LIBRARY_ID,
    track_id: `${id}-track`,
    frame_index: 0,
    time_ms: 0,
    bbox_x: 0,
    bbox_y: 0,
    bbox_width: 10,
    bbox_height: 10,
    created_at: NOW,
  });
  insertTestRow(db, "media_item_person_suggestions", {
    ...owned,
    tag_id: personId,
    best_similarity: 0.8,
    exemplar_face_instance_id: `${id}-face-grouped`,
    updated_at: NOW,
  });
  insertTestRow(db, "media_item_tags", { id: `${id}-tag`, ...owned, tag_id: personId, source: "manual", ...times });
  countPersonAndCluster(db, personId, clusterId);

  insertAlbum(db, albumId, personId, id);
  insertTestRow(db, "media_album_items", {
    id: `${id}-album-item`,
    ...owned,
    media_album_id: albumId,
    position: (db.prepare(`SELECT COUNT(*) AS cnt FROM media_album_items WHERE media_album_id = ?`).get(albumId) as { cnt: number }).cnt,
    created_at: NOW,
  });

  for (const status of ["pending", "synced"]) {
    insertTestRow(db, "sync_operation_log", {
      operation_id: `${id}-log-${status}`,
      library_id: LIBRARY_ID,
      media_id: id,
      operation_type: "media.upsert",
      occurred_at: NOW,
      payload_json: JSON.stringify({ sourcePath }),
      sync_status: status,
      created_at: NOW,
    });
  }
  insertFolderRows(db, pathModule.dirname(sourcePath));
}

/** Rows about a folder, as a scan and the dashboard leave them. */
export function insertFolderRows(db: SQLiteDatabase, folderPath: string): void {
  insertTestRow(db, "folder_analysis_status", { library_id: LIBRARY_ID, folder_path: folderPath, metadata_scanned_at: NOW, last_updated_at: NOW }, true);
  insertTestRow(db, "folder_quick_scan_snapshot", { library_id: LIBRARY_ID, folder_path: folderPath, dir_mtime_ms: 1, updated_at: NOW }, true);
  insertTestRow(db, "folder_ai_summary_cache", { folder_path: folderPath, computed_at_ms: 1, fingerprint: "test" }, true);
}

/** Rows that belong to the library and to no file. */
export function insertLibraryRows(db: SQLiteDatabase): void {
  insertTestRow(db, "media_libraries", { id: LIBRARY_ID, name: "Library", created_at: NOW, updated_at: NOW }, true);
  insertTestRow(db, "sync_checkpoint", { library_id: LIBRARY_ID, updated_at: NOW }, true);
  insertTestRow(db, "sync_conflicts", {
    id: "conflict",
    library_id: LIBRARY_ID,
    entity_type: "album",
    entity_id: "x",
    conflict_type: "test",
    local_payload_json: "{}",
    remote_payload_json: "{}",
    created_at: NOW,
  }, true);
}

/** Same rule as the scan: two or more files with one hash are a group. */
function groupDuplicates(db: SQLiteDatabase, strongHash: string): void {
  const { cnt } = db.prepare(`SELECT COUNT(*) AS cnt FROM fs_objects WHERE strong_hash = ?`).get(strongHash) as { cnt: number };
  if (cnt < 2) return;
  db.prepare(`UPDATE fs_objects SET duplicate_group_id = ? WHERE strong_hash = ?`).run(`dup:${strongHash}`, strongHash);
  db.prepare(`UPDATE media_items SET duplicate_group_id = ? WHERE library_id = ? AND content_hash = ?`).run(
    `dup:${strongHash}`,
    LIBRARY_ID,
    strongHash,
  );
}

function insertPersonAndCluster(db: SQLiteDatabase, personId: string, clusterId: string): void {
  const times = { created_at: NOW, updated_at: NOW };
  insertTestRow(db, "media_tags", { id: personId, library_id: LIBRARY_ID, name: personId, tag_type: "person", ...times }, true);
  insertTestRow(db, "person_groups", { id: "family", library_id: LIBRARY_ID, name: "Family", created_at: NOW }, true);
  insertTestRow(db, "person_tag_groups", { tag_id: personId, group_id: "family", library_id: LIBRARY_ID, created_at: NOW }, true);
  insertTestRow(db, "person_centroids", {
    tag_id: personId,
    library_id: LIBRARY_ID,
    embedding_model: "test",
    embedding_dimension: 3,
    centroid_json: VECTOR,
    updated_at: NOW,
  }, true);
  insertTestRow(db, "face_clusters", { id: clusterId, library_id: LIBRARY_ID, centroid_json: VECTOR, ...times }, true);
}

function countPersonAndCluster(db: SQLiteDatabase, personId: string, clusterId: string): void {
  db.prepare(
    `UPDATE person_centroids SET
       sample_count = (SELECT COUNT(*) FROM media_face_instances WHERE library_id = ?2 AND tag_id = ?1),
       similar_untagged_face_count = (SELECT COUNT(*) FROM media_item_person_suggestions WHERE library_id = ?2 AND tag_id = ?1)
     WHERE tag_id = ?1`,
  ).run({ 1: personId, 2: LIBRARY_ID });
  db.prepare(
    `UPDATE face_clusters SET
       member_count = (SELECT COUNT(*) FROM media_face_instances WHERE library_id = ?2 AND cluster_id = ?1),
       representative_face_id = (SELECT MIN(id) FROM media_face_instances WHERE library_id = ?2 AND cluster_id = ?1)
     WHERE id = ?1`,
  ).run({ 1: clusterId, 2: LIBRARY_ID });
}

/** The first item becomes the cover. */
function insertAlbum(db: SQLiteDatabase, albumId: string, personId: string, coverItemId: string): void {
  const times = { created_at: NOW, updated_at: NOW };
  insertTestRow(db, "media_albums", { id: albumId, library_id: LIBRARY_ID, name: albumId, cover_media_item_id: coverItemId, ...times }, true);
  insertTestRow(db, "media_album_person_tags", { album_id: albumId, tag_id: personId, library_id: LIBRARY_ID, created_at: NOW }, true);
  insertTestRow(db, "album_categories", { id: "trips", library_id: LIBRARY_ID, name: "Trips", ...times }, true);
  insertTestRow(db, "media_album_categories", { album_id: albumId, category_id: "trips", library_id: LIBRARY_ID, created_at: NOW }, true);
}

/** Names of all tables, without the internal ones of SQLite and of the search index. */
export function listTestTables(db: SQLiteDatabase): string[] {
  const rows = db
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB 'media_items_fts_*'
       ORDER BY name`,
    )
    .all() as Array<{ name: string }>;
  return rows.map((row) => row.name);
}

/** All rows of all tables, with their rowid. */
export function readAllTables(db: SQLiteDatabase): Record<string, Array<Record<string, unknown>>> {
  return Object.fromEntries(
    listTestTables(db).map((table) => [
      table,
      db.prepare(`SELECT rowid AS _rowid, * FROM ${table} ORDER BY rowid`).all() as Array<Record<string, unknown>>,
    ]),
  );
}
