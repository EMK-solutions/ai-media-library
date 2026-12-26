import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DependentRowIndex, MediaItemCascadeResult } from "./media-item-cascade";
import {
  insertFullMediaItem,
  insertLibraryRows,
  listTestTables,
  readAllTables,
  type FullMediaItemOptions,
} from "./media-item-test-data";

function canOpenSqlite(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Database = require("better-sqlite3") as new (path: string) => { close: () => void };
    const db = new Database(":memory:");
    db.close();
    return true;
  } catch {
    return false;
  }
}

const HAS_SQLITE = canOpenSqlite();
const LIBRARY_ID = "local-default";

/** Rows about one media item: `deleteMediaItemsCascade` deletes them. */
const DELETED_WITH_ITEM = [
  "fs_objects",
  "media_album_items",
  "media_embeddings",
  "media_face_instances",
  "media_face_track_samples",
  "media_face_tracks",
  "media_item_person_suggestions",
  "media_item_sources",
  "media_item_tags",
  "media_items",
  "media_items_fts",
  "media_speech_chunks",
  "sync_operation_log",
];
/** Rows about one folder: `forget-folder-records.ts` deletes them. */
const DELETED_WITH_FOLDER = ["folder_ai_summary_cache", "folder_analysis_status", "folder_quick_scan_snapshot"];
/** Rows that outlive an item but point to it or count it. */
const UPDATED = ["face_clusters", "media_albums", "person_centroids"];
const KEPT = [
  "album_categories",
  "media_album_categories",
  "media_album_person_tags",
  "media_libraries",
  "media_tags",
  "person_groups",
  "person_tag_groups",
  "schema_migrations",
  "sync_checkpoint",
  "sync_conflicts",
];

let client!: typeof import("./client");
let cascade!: typeof import("./media-item-cascade");
let reconciliation!: typeof import("./media-item-reconciliation");
let keywordSearch!: typeof import("./keyword-search");
let tmpDir = "";

const pathOf = (id: string): string => `D:\\Photos\\set\\${id}.jpg`;

function add(id: string, options: Partial<FullMediaItemOptions> = {}): void {
  insertFullMediaItem(client.getDesktopDatabase(), { id, sourcePath: pathOf(id), ...options });
}

function loadIndex(ids: string[], includePendingLog = true): DependentRowIndex {
  return cascade.loadDependentRowIndex(client.getDesktopDatabase(), LIBRARY_ID, new Set(ids), { includePendingLog });
}

function remove(ids: string[], index = loadIndex(ids)): MediaItemCascadeResult {
  const db = client.getDesktopDatabase();
  const targets = ids.map((id) => ({ id, sourcePath: pathOf(id) }));
  return db.transaction(() => cascade.deleteMediaItemsCascade(db, LIBRARY_ID, targets, index))();
}

function all(sql: string, ...args: unknown[]): unknown[] {
  return client.getDesktopDatabase().prepare(sql).all(...args);
}

function run(sql: string, ...args: unknown[]): void {
  client.getDesktopDatabase().prepare(sql).run(...args);
}

describe.skipIf(!HAS_SQLITE)("deleteMediaItemsCascade", () => {
  beforeAll(async () => {
    client = await import("./client");
    cascade = await import("./media-item-cascade");
    reconciliation = await import("./media-item-reconciliation");
    keywordSearch = await import("./keyword-search");
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-cascade-"));
    client.initDesktopDatabase(tmpDir);
    insertLibraryRows(client.getDesktopDatabase());
  });

  afterEach(() => {
    client.__closeDesktopDatabaseForTesting();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("has a decision for every table of the database", () => {
    const db = client.getDesktopDatabase();
    const decided = [...DELETED_WITH_ITEM, ...DELETED_WITH_FOLDER, ...UPDATED, ...KEPT];
    expect(new Set(decided).size).toBe(decided.length);
    const undecided = listTestTables(db).filter((table) => !decided.includes(table));
    expect(
      undecided,
      `New table ${undecided.join(", ")}: decide in media-item-cascade.ts or forget-folder-records.ts what happens to it, then add it to a list in this test and to media-item-test-data.ts`,
    ).toEqual([]);
    expect(listTestTables(db)).toEqual([...decided].sort());

    // A table with an item ID cannot be among the kept ones, and the test data must fill every table.
    const withItemId = listTestTables(db).filter((table) =>
      (all(`SELECT name FROM pragma_table_info(?)`, table) as Array<{ name: string }>).some((column) =>
        ["media_item_id", "media_id"].includes(column.name),
      ),
    );
    expect(withItemId.filter((table) => !DELETED_WITH_ITEM.includes(table))).toEqual([]);
    add("item-a");
    const empty = Object.entries(readAllTables(db)).filter(([, rows]) => rows.length === 0);
    expect(empty.map(([table]) => table)).toEqual([]);
  });

  it("deletes every row of one item and leaves all other rows as they were", () => {
    const db = client.getDesktopDatabase();
    for (const id of ["item-b", "item-a", "item-c"]) add(id);
    const before = readAllTables(db);
    const result = remove(["item-a"]);
    const after = readAllTables(db);

    const isOfItemA = (row: Record<string, unknown>): boolean => JSON.stringify(row).includes("item-a");
    const expected = Object.fromEntries(
      Object.entries(before).map(([table, rows]) => {
        if (table === "media_albums") {
          return [table, rows.map((row) => (isOfItemA(row) ? { ...row, cover_media_item_id: null } : row))];
        }
        if (table === "person_centroids") {
          return [table, rows.map((row) => (row.tag_id === "person-a" ? { ...row, similar_untagged_face_count: 0 } : row))];
        }
        // An entry that was already sent stays.
        const stays = (row: Record<string, unknown>): boolean => !isOfItemA(row) || row.sync_status === "synced";
        return [table, rows.filter(stays)];
      }),
    );
    expect(after).toEqual(expected);
    for (const table of DELETED_WITH_ITEM) {
      expect(before[table].length, table).toBeGreaterThan(after[table].length);
    }
    expect(result).toEqual({
      faceInstances: 2,
      embeddings: 1,
      albumItems: 1,
      itemTags: 1,
      sources: 1,
      fsObjects: 1,
      mediaItems: 1,
      deletedFaceIds: expect.arrayContaining(["item-a-face-named", "item-a-face-grouped"]),
      affectedTagIds: ["person-a"],
    });
    expect(result.deletedFaceIds).toHaveLength(2);
  });

  it("takes the item out of the search index", () => {
    add("item-a", { searchWord: "lighthouse" });
    add("item-b", { searchWord: "lighthouse" });
    remove(["item-a"]);
    expect(all(`SELECT media_item_id FROM media_items_fts WHERE media_items_fts MATCH 'lighthouse'`)).toEqual([
      { media_item_id: "item-b" },
    ]);
    expect(keywordSearch.searchByKeyword("lighthouse", {}).map((row) => row.mediaItemId)).toEqual(["item-b"]);
    run(`INSERT INTO media_items_fts (media_items_fts) VALUES ('integrity-check')`);
  });

  it("does not delete a search row or log row whose rowid now belongs to another item", () => {
    add("item-a");
    add("item-b");
    const index = loadIndex(["item-a"]);
    const ftsRowId = index.ftsRowIds.get("item-a")![0];
    const logRowId = index.pendingLogRowIds.get("item-a")![0];
    run(`DELETE FROM media_items_fts WHERE media_item_id IN ('item-a', 'item-b')`);
    run(
      `INSERT INTO media_items_fts (rowid, media_item_id, library_id, title) VALUES (?, 'item-b', ?, 'reused')`,
      ftsRowId,
      LIBRARY_ID,
    );
    run(`DELETE FROM sync_operation_log WHERE sync_status = 'pending'`);
    run(
      `INSERT INTO sync_operation_log
         (rowid, operation_id, library_id, media_id, operation_type, occurred_at, payload_json, created_at)
       VALUES (?, 'reused', ?, 'item-b', 'media.upsert', '', '{}', '')`,
      logRowId,
      LIBRARY_ID,
    );
    remove(["item-a"], index);
    expect(all(`SELECT rowid, media_item_id FROM media_items_fts`)).toEqual([
      { rowid: ftsRowId, media_item_id: "item-b" },
    ]);
    expect(all(`SELECT media_id FROM sync_operation_log WHERE sync_status = 'pending'`)).toEqual([
      { media_id: "item-b" },
    ]);
  });

  describe("face groups", () => {
    const clusters = (): unknown[] =>
      all(`SELECT id, member_count, representative_face_id FROM face_clusters ORDER BY id`);

    it("counts again and keeps a picture that is still there", () => {
      for (const id of ["item-a", "item-b", "item-c"]) add(id, { clusterId: "group" });
      remove(["item-c"]);
      expect(clusters()).toEqual([{ id: "group", member_count: 2, representative_face_id: "item-a-face-grouped" }]);
    });

    it("replaces a deleted picture by the best face, untagged ones first", () => {
      for (const id of ["item-a", "item-b", "item-c", "item-d", "item-e"]) add(id, { clusterId: "group" });
      const setFace = (id: string, confidence: number | null, tagId: string | null): void =>
        run(`UPDATE media_face_instances SET confidence = ?, tag_id = ? WHERE id = ?`, confidence, tagId, `${id}-face-grouped`);
      setFace("item-b", 0.99, "person-b");
      setFace("item-c", null, null);
      setFace("item-d", 0.7, null);
      setFace("item-e", 0.7, null);
      remove(["item-a"]);
      expect(clusters()).toEqual([{ id: "group", member_count: 4, representative_face_id: "item-d-face-grouped" }]);
    });

    it("replaces a deleted picture that had left the group when it got a name", () => {
      for (const id of ["item-a", "item-b"]) add(id, { clusterId: "group" });
      run(`UPDATE media_face_instances SET cluster_id = NULL, tag_id = 'person-a' WHERE id = 'item-a-face-grouped'`);
      remove(["item-a"]);
      expect(clusters()).toEqual([{ id: "group", member_count: 1, representative_face_id: "item-b-face-grouped" }]);
    });

    it("deletes an empty group and keeps one that was merged into a person", () => {
      add("item-a");
      add("item-b");
      run(`UPDATE face_clusters SET merged_into_tag_id = 'person-b' WHERE id = 'cluster-b'`);
      const merged = all(`SELECT * FROM face_clusters WHERE id = 'cluster-b'`);
      remove(["item-a", "item-b"]);
      expect(all(`SELECT * FROM face_clusters`)).toEqual(merged);
    });
  });

  it("lowers the number of similar faces of a person, never below 0, and leaves an unknown one", () => {
    for (const id of ["item-a", "item-b", "item-c"]) add(id, { personId: "person" });
    add("item-d");
    add("item-e");
    run(`UPDATE person_centroids SET similar_untagged_face_count = 0 WHERE tag_id = 'person-d'`);
    run(`UPDATE person_centroids SET similar_untagged_face_count = NULL WHERE tag_id = 'person-e'`);
    remove(["item-a", "item-b", "item-d", "item-e"]);
    expect(all(`SELECT tag_id, similar_untagged_face_count AS cnt FROM person_centroids ORDER BY tag_id`)).toEqual([
      { tag_id: "person", cnt: 1 },
      { tag_id: "person-d", cnt: 0 },
      { tag_id: "person-e", cnt: null },
    ]);
  });

  it("keeps the album, its order and other covers, also when the album is empty", () => {
    for (const id of ["item-a", "item-b", "item-c"]) add(id, { albumId: "album" });
    add("item-d");
    const items = (): unknown[] =>
      all(`SELECT media_item_id AS id, position FROM media_album_items WHERE media_album_id = 'album' ORDER BY position`);
    const covers = (): unknown[] => all(`SELECT id, cover_media_item_id AS cover FROM media_albums ORDER BY id`);
    remove(["item-b"]);
    expect(items()).toEqual([{ id: "item-a", position: 0 }, { id: "item-c", position: 2 }]);
    expect(covers()).toEqual([{ id: "album", cover: "item-a" }, { id: "album-d", cover: "item-d" }]);
    remove(["item-a", "item-c"]);
    expect(items()).toEqual([]);
    expect(covers()).toEqual([{ id: "album", cover: null }, { id: "album-d", cover: "item-d" }]);
  });

  it("dissolves a duplicate group only when fewer than two files are left", () => {
    for (const id of ["item-a", "item-b", "item-c"]) add(id, { strongHash: "same" });
    for (const id of ["item-x", "item-y"]) add(id, { strongHash: "other" });
    const groups = (table: string): unknown[] =>
      all(`SELECT duplicate_group_id AS id, COUNT(*) AS cnt FROM ${table} GROUP BY duplicate_group_id ORDER BY 1`);
    remove(["item-a"]);
    for (const table of ["fs_objects", "media_items"]) {
      expect(groups(table), table).toEqual([{ id: "dup:other", cnt: 2 }, { id: "dup:same", cnt: 2 }]);
    }
    remove(["item-b"]);
    for (const table of ["fs_objects", "media_items"]) {
      expect(groups(table), table).toEqual([{ id: null, cnt: 1 }, { id: "dup:other", cnt: 2 }]);
    }
  });

  it("deletes only pending log rows of the items, and none when the log is kept", () => {
    add("item-a");
    add("item-b");
    const log = (): unknown[] => all(`SELECT operation_id AS id FROM sync_operation_log ORDER BY 1`);
    remove(["item-a"], loadIndex(["item-a"], true));
    const rest = [{ id: "item-a-log-synced" }, { id: "item-b-log-pending" }, { id: "item-b-log-synced" }];
    expect(log()).toEqual(rest);
    remove(["item-b"], loadIndex(["item-b"], false));
    expect(log()).toEqual(rest);
  });

  it("changes nothing without targets", () => {
    const db = client.getDesktopDatabase();
    add("item-a");
    const before = readAllTables(db);
    expect(remove([])).toMatchObject({ mediaItems: 0, deletedFaceIds: [], affectedTagIds: [] });
    expect(readAllTables(db)).toEqual(before);
  });

  it("deletes 400 items at once", () => {
    const db = client.getDesktopDatabase();
    const ids = Array.from({ length: 400 }, (_, index) => `gone-${index}.`);
    db.transaction(() => {
      for (const id of [...ids, "item-kept"]) add(id, { personId: "person", clusterId: "group", albumId: "album" });
    })();
    expect(remove(ids)).toMatchObject({ mediaItems: 400, faceInstances: 800, affectedTagIds: ["person"] });
    for (const table of DELETED_WITH_ITEM) {
      const rows = readAllTables(db)[table].filter((row) => row.sync_status !== "synced");
      expect(rows.filter((row) => !JSON.stringify(row).includes("item-kept")), table).toEqual([]);
      expect(rows.length, table).toBeGreaterThan(0);
    }
  });

  it("finds the items by their ID and not by reading the library", () => {
    const db = client.getDesktopDatabase();
    const ids = Array.from({ length: 50 }, (_, index) => `item-${index}.`);
    for (const id of ids) add(id);
    const index = loadIndex(ids);
    const statements: string[] = [];
    const prepare = db.prepare.bind(db);
    db.prepare = ((sql: string) => {
      statements.push(sql);
      return prepare(sql);
    }) as typeof db.prepare;
    remove(ids, index);
    Reflect.deleteProperty(db, "prepare");

    const planOf = (start: string): string => {
      const sql = statements.find((statement) => statement.startsWith(start))!;
      const rows = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...Array<string>((sql.match(/\?/g) ?? []).length).fill("x"));
      return (rows as Array<{ detail: string }>).map((row) => row.detail).join("\n");
    };
    expect(planOf("DELETE FROM media_items ")).toMatch(/SEARCH media_items USING .*\(id=\?\)/);
    for (const table of ["media_item_tags", "media_item_sources"]) {
      expect(planOf(`DELETE FROM ${table} `), table).toMatch(/SEARCH .*\(media_item_id=\?\)/);
    }
  });

  it("purges more than one batch, with the same numbers as before and with the log kept", () => {
    const db = client.getDesktopDatabase();
    const ids = Array.from({ length: 401 }, (_, index) => `gone-${index}.`);
    db.transaction(() => {
      for (const id of [...ids, "item-kept"]) add(id);
      db.prepare(`UPDATE media_items SET deleted_at = '2020-01-01T00:00:00.000Z' WHERE id <> 'item-kept'`).run();
    })();
    const log = all(`SELECT * FROM sync_operation_log ORDER BY rowid`);
    expect(reconciliation.purgeDeletedMediaItems()).toEqual({
      purgedMediaItems: 401,
      purgedFaceInstances: 802,
      purgedEmbeddings: 401,
      purgedAlbumItems: 401,
      purgedItemTags: 401,
      purgedFsObjects: 401,
      purgedSources: 401,
    });
    expect(all(`SELECT * FROM sync_operation_log ORDER BY rowid`)).toEqual(log);
    for (const table of ["media_items_fts", "media_face_tracks", "media_item_person_suggestions"]) {
      expect(all(`SELECT media_item_id AS id FROM ${table}`), table).toEqual([{ id: "item-kept" }]);
    }
    // An active item is not purged, even when its ID is given.
    expect(reconciliation.hardPurgeSoftDeletedMediaItemsByIds(["item-kept"]).purgedMediaItems).toBe(0);
  });

  it("does nothing in the database when a batch fails", () => {
    const db = client.getDesktopDatabase();
    add("item-a");
    run(`UPDATE media_items SET deleted_at = '2020-01-01T00:00:00.000Z'`);
    run(`CREATE TRIGGER refuse BEFORE DELETE ON media_items BEGIN SELECT RAISE(ABORT, 'refused'); END`);
    const before = readAllTables(db);
    expect(() => reconciliation.purgeDeletedMediaItems()).toThrow("refused");
    expect(readAllTables(db)).toEqual(before);
  });
});
