import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFolderScope } from "../lib/folder-scope";
import type { ForgetFolderOutcome } from "./forget-folder-records";
import { insertFullMediaItem, insertLibraryRows, insertTestRow, readAllTables } from "./media-item-test-data";

type SQLiteDatabase = Database.Database;

function canOpenSqlite(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SqliteDatabase = require("better-sqlite3") as new (path: string) => { close: () => void };
    new SqliteDatabase(":memory:").close();
    return true;
  } catch {
    return false;
  }
}

const LIBRARY_ID = "local-default";
const NOW = "2026-01-01T00:00:00.000Z";
const FOLDER = "D:\\Photos";
const ITEMS_INSIDE = 120;

let client!: typeof import("./client");
let records!: typeof import("./forget-folder-records");
let tmpDir = "";

class Crash extends Error {}

const forget = (onProgress = (): void => undefined): Promise<ForgetFolderOutcome> =>
  records.forgetFolderRecords(FOLDER, createFolderScope(FOLDER, []), { beforeRound: async () => true, onProgress });

function openCopy(name: string): SQLiteDatabase {
  client.__closeDesktopDatabaseForTesting();
  const dir = path.join(tmpDir, name);
  fs.mkdirSync(dir);
  fs.copyFileSync(path.join(tmpDir, "template", "desktop-media.db"), path.join(dir, "desktop-media.db"));
  client.initDesktopDatabase(dir);
  return client.getDesktopDatabase();
}

/** Closes the database, as after a crash, and opens it again. */
function reopen(name: string): SQLiteDatabase {
  client.__closeDesktopDatabaseForTesting();
  client.initDesktopDatabase(path.join(tmpDir, name));
  return client.getDesktopDatabase();
}

/**
 * Throws after commit number `crashAt`. Also collects the writes outside a transaction, because a crash
 * after one of them would not be tested.
 */
function crashAfterCommit(db: SQLiteDatabase, crashAt: number): { commits: string[]; looseWrites: string[] } {
  const seen = { commits: [] as string[], looseWrites: [] as string[] };
  let written: string[] = [];
  const prepare = db.prepare.bind(db);
  db.prepare = ((sql: string) => {
    const statement = prepare(sql);
    const run = statement.run.bind(statement);
    statement.run = ((...args: unknown[]) => {
      if (!db.inTransaction) seen.looseWrites.push(sql);
      const result = run(...args);
      if (result.changes > 0) written.push(/(?:FROM|INTO|UPDATE) (\w+)/.exec(sql)![1]);
      return result;
    }) as typeof statement.run;
    return statement;
  }) as typeof db.prepare;
  const transaction = db.transaction.bind(db);
  db.transaction = ((work: () => unknown) => ({
    immediate: () => {
      written = [];
      const result = transaction(work).immediate();
      seen.commits.push([...new Set(written)].sort().join(" "));
      if (seen.commits.length === crashAt) throw new Crash();
      return result;
    },
  })) as unknown as typeof db.transaction;
  return seen;
}

/** The time of a change differs between two runs. */
function content(db: SQLiteDatabase): unknown {
  const tables = readAllTables(db);
  for (const table of ["person_centroids", "face_clusters"]) {
    tables[table] = tables[table].map((row) => ({ ...row, updated_at: "" }));
  }
  return tables;
}

function expectConsistent(db: SQLiteDatabase, where: string): void {
  const rows = (sql: string): unknown[] => db.prepare(sql).all();
  expect(rows(`PRAGMA integrity_check`), where).toEqual([{ integrity_check: "ok" }]);
  db.exec(`INSERT INTO media_items_fts (media_items_fts) VALUES ('integrity-check')`);
  for (const table of [
    "media_items_fts",
    "media_embeddings",
    "media_speech_chunks",
    "media_face_instances",
    "media_face_tracks",
    "media_item_person_suggestions",
    "media_item_tags",
    "media_item_sources",
    "media_album_items",
  ]) {
    const lost = rows(`SELECT * FROM ${table} WHERE media_item_id NOT IN (SELECT id FROM media_items) AND media_item_id <> 'long-gone'`);
    expect(lost, `${where}: ${table}`).toEqual([]);
  }
  const problems: Record<string, string> = {
    samples: `SELECT id FROM media_face_track_samples WHERE track_id NOT IN (SELECT id FROM media_face_tracks)`,
    log: `SELECT media_id FROM sync_operation_log WHERE sync_status = 'pending' AND media_id NOT IN (SELECT id FROM media_items)`,
    covers: `SELECT id FROM media_albums WHERE cover_media_item_id NOT IN (SELECT id FROM media_items)`,
    files: `SELECT id FROM media_items WHERE source_path NOT IN (SELECT current_path FROM fs_objects)`,
    clusters: `SELECT id FROM face_clusters c WHERE member_count = 0
               OR member_count <> (SELECT COUNT(*) FROM media_face_instances WHERE cluster_id = c.id)
               OR representative_face_id NOT IN (SELECT id FROM media_face_instances)`,
    similar: `SELECT tag_id FROM person_centroids pc WHERE similar_untagged_face_count <>
              (SELECT COUNT(*) FROM media_item_person_suggestions WHERE tag_id = pc.tag_id)`,
    suggestions: `SELECT tag_id FROM media_item_person_suggestions WHERE tag_id NOT IN (SELECT tag_id FROM person_centroids)`,
    groups: `SELECT duplicate_group_id FROM fs_objects WHERE duplicate_group_id IS NOT NULL
             GROUP BY duplicate_group_id HAVING COUNT(*) < 2`,
    itemGroups: `SELECT id FROM media_items WHERE duplicate_group_id IS NOT NULL AND duplicate_group_id NOT IN
                 (SELECT duplicate_group_id FROM fs_objects WHERE duplicate_group_id IS NOT NULL)`,
  };
  for (const [name, sql] of Object.entries(problems)) expect(rows(sql), `${where}: ${name}`).toEqual([]);

  const { cnt } = db.prepare(`SELECT COUNT(*) AS cnt FROM media_items WHERE source_path GLOB 'D:\\Photos\\*'`).get() as { cnt: number };
  if (cnt < ITEMS_INSIDE) {
    for (const table of ["folder_analysis_status", "folder_quick_scan_snapshot"]) {
      expect(rows(`SELECT folder_path FROM ${table} WHERE folder_path GLOB 'D:\\Photos\\*'`), `${where}: ${table}`).toEqual([]);
    }
  }
}

function insertTemplate(db: SQLiteDatabase): void {
  insertLibraryRows(db);
  db.transaction(() => {
    for (let index = 0; index < ITEMS_INSIDE; index += 1) {
      insertFullMediaItem(db, {
        id: `in-${index}.`,
        sourcePath: `${FOLDER}\\set ${index % 7}\\${index}.jpg`,
        // Persons, groups, albums and duplicates that go over several batches and out of the folder.
        // The last item has the last face of `person-0`.
        personId: `person-${(index + 1) % 3}`,
        clusterId: `cluster-${index % 4}`,
        albumId: `album-${index % 2}`,
        strongHash: `hash-${index % 60}`,
      });
    }
    for (let index = 0; index < 10; index += 1) {
      insertFullMediaItem(db, {
        id: `out-${index}.`,
        sourcePath: `D:\\Photos 2\\${index}.jpg`,
        personId: `person-${1 + (index % 3)}`,
        clusterId: `cluster-${1 + (index % 4)}`,
        albumId: `album-${1 + (index % 2)}`,
        strongHash: `hash-${index}`,
      });
    }
    // Only `person-0` has no face outside. Others are suggested for files outside.
    insertTestRow(db, "media_item_person_suggestions", {
      library_id: LIBRARY_ID,
      media_item_id: "out-0.",
      tag_id: "person-0",
      best_similarity: 0.7,
      updated_at: NOW,
    });
    // A second file of the last item, which only its own transaction can find.
    insertTestRow(db, "media_item_sources", {
      id: "second-source",
      library_id: LIBRARY_ID,
      media_item_id: `in-${ITEMS_INSIDE - 1}.`,
      source_path: `${FOLDER}\\copy.jpg`,
      created_at: NOW,
      updated_at: NOW,
    });
    insertTestRow(db, "fs_objects", {
      id: "second-file",
      library_id: LIBRARY_ID,
      current_path: `${FOLDER}\\copy.jpg`,
      last_seen_at: NOW,
      created_at: NOW,
      updated_at: NOW,
    });
    db.prepare(`UPDATE person_centroids SET similar_untagged_face_count = similar_untagged_face_count + 1 WHERE tag_id = 'person-0'`).run();
    db.prepare(`UPDATE media_face_instances SET embedding_json = '[0,1,0]' WHERE id LIKE 'in-%'`).run();
    for (let index = 0; index < 401; index += 1) {
      insertTestRow(db, "media_item_sources", {
        id: `lost-${index}`,
        library_id: LIBRARY_ID,
        media_item_id: "long-gone",
        source_path: `${FOLDER}\\lost\\${index}.jpg`,
        status: "deleted",
        created_at: NOW,
        updated_at: NOW,
      });
    }
  })();
}

describe.skipIf(!canOpenSqlite())("forgetFolderRecords after a crash", () => {
  beforeAll(async () => {
    client = await import("./client");
    records = await import("./forget-folder-records");
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-forget-crash-"));
    client.initDesktopDatabase(path.join(tmpDir, "template"));
    insertTemplate(client.getDesktopDatabase());
    client.__closeDesktopDatabaseForTesting();
  });

  afterEach(() => {
    client.__closeDesktopDatabaseForTesting();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("is consistent after every transaction, and a second run ends like one without a crash", async () => {
    const db = openCopy("whole");
    expectConsistent(db, "before");
    const readOutside = (from: SQLiteDatabase): unknown[] => from.prepare(`SELECT * FROM media_items WHERE id LIKE 'out-%'`).all();
    const outside = readOutside(db) as Array<Record<string, unknown>>;
    const seen = crashAfterCommit(db, 0);
    expect(await forget()).toMatchObject({ status: "done", itemCount: ITEMS_INSIDE });
    expect(seen.looseWrites).toEqual([]);
    // Every kind of transaction is there: folders, four batches, lost paths, the persons with a face inside.
    const kinds = [/^folder_ai_summary_cache folder_analysis_status/, /media_items\b/, /^media_item_sources$/, /person_centroids$/];
    const count = (kind: RegExp): number => seen.commits.filter((tables) => kind.test(tables)).length;
    expect(kinds.map(count)).toEqual([1, 4, 2, 3]);
    const whole = reopen("whole");
    expectConsistent(whole, "whole");
    // Their duplicates were all inside.
    expect(readOutside(whole)).toEqual(outside.map((row) => ({ ...row, duplicate_group_id: null })));
    const expected = content(whole);
    let finished = 0;

    for (let crashAt = 1; crashAt <= seen.commits.length; crashAt += 1) {
      const name = `crash-${crashAt}`;
      crashAfterCommit(openCopy(name), crashAt);
      expect(await forget(), name).toMatchObject({ status: "failed", error: expect.any(Crash) });
      const crashed = reopen(name);
      expectConsistent(crashed, name);
      // With no item left, the app does not offer the deletion again. So everything must be done.
      if (records.countFolderRecords(createFolderScope(FOLDER, [])) === 0) {
        finished += 1;
        expect(content(crashed), `${name}, no item left`).toEqual(expected);
      }
      expect(await forget(), name).toMatchObject({ status: "done" });
      expect(content(client.getDesktopDatabase()), name).toEqual(expected);
    }
    expect(finished).toBeGreaterThan(0);
  }, 60_000);

  it("has nothing left to do without items, also when the last item leaves the folder meanwhile", async () => {
    /** The item without persons is always the last one. Other code moves it after the first batch. */
    const forgetWhileMoved = (db: SQLiteDatabase): Promise<ForgetFolderOutcome> => {
      let isMoved = false;
      return forget(() => {
        if (isMoved) return;
        isMoved = true;
        expect(db.prepare(`UPDATE media_items SET source_path = 'D:\\Other\\60.jpg' WHERE id = 'in-60.'`).run().changes).toBe(1);
        db.prepare(`UPDATE media_item_sources SET source_path = 'D:\\Other\\60.jpg' WHERE media_item_id = 'in-60.'`).run();
      });
    };
    const openPrepared = (name: string): SQLiteDatabase => {
      const db = openCopy(name);
      db.prepare(`UPDATE media_face_instances SET tag_id = NULL WHERE media_item_id = 'in-60.'`).run();
      return db;
    };
    const db = openPrepared("moved");
    const { commits } = crashAfterCommit(db, 0);
    expect(await forgetWhileMoved(db)).toMatchObject({ status: "done", itemCount: ITEMS_INSIDE - 1 });
    let finished = 0;
    for (let crashAt = 1; crashAt <= commits.length; crashAt += 1) {
      const name = `moved-${crashAt}`;
      const crashing = openPrepared(name);
      crashAfterCommit(crashing, crashAt);
      expect(await forgetWhileMoved(crashing), name).toMatchObject({ status: "failed" });
      const crashed = reopen(name);
      if (records.countFolderRecords(createFolderScope(FOLDER, [])) > 0) continue;
      finished += 1;
      const before = content(crashed);
      expect(await forget(), name).toMatchObject({ status: "done", itemCount: 0 });
      expect(content(crashed), `${name}, no item left`).toEqual(before);
    }
    expect(finished).toBeGreaterThan(0);
  }, 60_000);

  it("keeps finished batches when the progress report throws", async () => {
    const db = openCopy("progress");
    const outcome = await forget(() => {
      throw new Crash();
    });
    expect(outcome).toMatchObject({ status: "failed", itemCount: 50 });
    // The face pictures of the finished batch can be deleted.
    expect(outcome.deletedFaceIds.size).toBe(100);
    expect(records.countFolderRecords(createFolderScope(FOLDER, []))).toBe(ITEMS_INSIDE - 50);
    expectConsistent(db, "progress");
    expect(await forget()).toMatchObject({ status: "done", itemCount: ITEMS_INSIDE - 50 });
    expect(db.prepare(`SELECT tag_id AS id, sample_count AS cnt, centroid_json AS vector FROM person_centroids ORDER BY 1`).all()).toEqual([
      { id: "person-1", cnt: 4, vector: "[1,0,0]" },
      { id: "person-2", cnt: 3, vector: "[1,0,0]" },
      { id: "person-3", cnt: 3, vector: "[1,0,0]" },
    ]);
  });
});
