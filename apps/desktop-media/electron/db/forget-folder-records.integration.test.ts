import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFolderScope } from "../lib/folder-scope";
import type { ForgetFolderOptions, ForgetFolderOutcome } from "./forget-folder-records";
import {
  insertFolderRows,
  insertFullMediaItem,
  insertLibraryRows,
  insertTestRow,
  readAllTables,
  type FullMediaItemOptions,
} from "./media-item-test-data";

type Tables = ReturnType<typeof readAllTables>;
type Row = Tables[string][number];

function canOpenSqlite(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Database = require("better-sqlite3") as new (path: string) => { close: () => void };
    new Database(":memory:").close();
    return true;
  } catch {
    return false;
  }
}

const LIBRARY_ID = "local-default";
const NOW = "2026-01-01T00:00:00.000Z";
const PHOTO = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../test-assets/e2e-photos/face-detect-sample-01.jpg");

let client!: typeof import("./client");
let records!: typeof import("./forget-folder-records");
let faces!: typeof import("./face-embeddings");
let tmpDir = "";

function add(id: string, sourcePath: string, options: Partial<FullMediaItemOptions> = {}): void {
  insertFullMediaItem(client.getDesktopDatabase(), { id, sourcePath, ...options });
}

function addMany(count: number, folder: string, options: Partial<FullMediaItemOptions> = {}): void {
  client.getDesktopDatabase().transaction(() => {
    for (let index = 0; index < count; index += 1) add(`many-${index}.`, `${folder}\\${index}.jpg`, options);
  })();
}

function addSource(itemId: string, sourcePath: string, status = "active"): void {
  insertTestRow(client.getDesktopDatabase(), "media_item_sources", {
    id: `second-source-${itemId}`,
    library_id: LIBRARY_ID,
    media_item_id: itemId,
    source_path: sourcePath,
    status,
    created_at: NOW,
    updated_at: NOW,
  });
}

function addFsObject(id: string, currentPath: string, strongHash: string | null = null): void {
  insertTestRow(client.getDesktopDatabase(), "fs_objects", {
    id,
    library_id: LIBRARY_ID,
    current_path: currentPath,
    strong_hash: strongHash,
    last_seen_at: NOW,
    created_at: NOW,
    updated_at: NOW,
  });
}

function all(sql: string, ...args: unknown[]): unknown[] {
  return client.getDesktopDatabase().prepare(sql).all(...args);
}

function run(sql: string, ...args: unknown[]): void {
  client.getDesktopDatabase().prepare(sql).run(...args);
}

function read(): Tables {
  return readAllTables(client.getDesktopDatabase());
}

const count = (folder: string, kept: string[] = []): number => records.countFolderRecords(createFolderScope(folder, kept));

function forget(
  folder: string,
  kept: string[] = [],
  options: Partial<ForgetFolderOptions> = {},
): Promise<ForgetFolderOutcome> {
  return records.forgetFolderRecords(folder, createFolderScope(folder, kept), {
    beforeRound: async () => true,
    onProgress: () => undefined,
    ...options,
  });
}

/** `before` without everything about the items and folders. Each item must have its own person, group and album. */
function without(before: Tables, itemIds: string[], folders: string[], summaryFolders = folders): Tables {
  const names = itemIds.flatMap((id) => [`"${id}`, `"person-${id.replace("item-", "")}"`]);
  const change = (table: string, row: Row): Row | null => {
    if (["folder_analysis_status", "folder_quick_scan_snapshot"].includes(table)) {
      return folders.includes(row.folder_path as string) ? null : row;
    }
    if (table === "folder_ai_summary_cache") return summaryFolders.includes(row.folder_path as string) ? null : row;
    // The user made these, and an entry that was already sent stays.
    if (["media_tags", "person_tag_groups", "media_album_person_tags"].includes(table)) return row;
    if (row.sync_status === "synced") return row;
    if (table === "media_albums") {
      return itemIds.includes(row.cover_media_item_id as string) ? { ...row, cover_media_item_id: null } : row;
    }
    return names.some((name) => JSON.stringify(row).includes(name)) ? null : row;
  };
  return Object.fromEntries(
    Object.entries(before).map(([table, rows]) => [
      table,
      rows.map((row) => change(table, row)).filter((row) => row !== null),
    ]),
  );
}

describe.skipIf(!canOpenSqlite())("forgetFolderRecords", () => {
  beforeAll(async () => {
    client = await import("./client");
    records = await import("./forget-folder-records");
    faces = await import("./face-embeddings");
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-forget-"));
    client.initDesktopDatabase(tmpDir);
    insertLibraryRows(client.getDesktopDatabase());
  });

  afterEach(() => {
    client.__closeDesktopDatabaseForTesting();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it.each([
    ["a similar name", "D:\\Doc", "D:\\Doc\\sub", "D:\\Docs"],
    ["% and _ in the name", "D:\\100%_a", "D:\\100%_a", "D:\\100x_ab"],
    ["_ for any letter", "D:\\a_b", "D:\\a_b", "D:\\axb"],
    ["other letter case on Windows", "d:\\PHOTOS\\", "D:\\Photos\\sub", "D:\\Photos2"],
    ["a server path", "\\\\nas\\share\\photos", "\\\\nas\\share\\photos\\x", "\\\\nas\\share2\\photos"],
    ["a POSIX path", "/home/a", "/home/a/sub", "/home/A"],
  ])("deletes only the records of the folder: %s", async (_name, folder, inside, outside) => {
    const separator = folder.startsWith("/") ? "/" : "\\";
    add("item-a", `${inside}${separator}a.jpg`);
    add("item-b", `${outside}${separator}b.jpg`);
    add("item-c", `${inside}${separator}c.jpg`);
    const before = read();
    expect(count(folder)).toBe(2);
    expect(await forget(folder)).toEqual({
      status: "done",
      itemCount: 2,
      deletedFaceIds: new Set(["item-a-face-named", "item-a-face-grouped", "item-c-face-named", "item-c-face-grouped"]),
    });
    // The cache of the app ignores letter case, so a POSIX folder that differs only there loses its cache too.
    const summaries = folder === "/home/a" ? [inside, outside] : [inside];
    expect(read()).toEqual(without(before, ["item-a", "item-c"], [inside], summaries));
    expect(count(folder)).toBe(0);
  });

  it("leaves a kept folder inside the removed one as it was", async () => {
    add("item-a", "D:\\Photos\\a.jpg");
    add("item-b", "D:\\Photos\\Keep\\b.jpg");
    add("item-c", "D:\\Photos\\Keep\\deep\\c.jpg");
    const before = read();
    expect(count("D:\\Photos", ["d:\\photos\\keep"])).toBe(1);
    expect(await forget("D:\\Photos", ["d:\\photos\\keep"])).toMatchObject({ status: "done", itemCount: 1 });
    // The dashboard summaries are only a cache and are dropped for all subfolders.
    const summaries = ["D:\\Photos", "D:\\Photos\\Keep", "D:\\Photos\\Keep\\deep"];
    expect(read()).toEqual(without(before, ["item-a"], ["D:\\Photos"], summaries));
  });

  it.each([["D:\\"], ["d:\\photos"], ["D:\\Photos\\"]])("changes nothing when %s stays in the library", async (kept) => {
    add("item-a", "D:\\Photos\\a.jpg");
    run(`UPDATE person_centroids SET sample_count = 7`);
    const before = read();
    expect(count("D:\\Photos", [kept])).toBe(0);
    expect(await forget("D:\\Photos", [kept])).toEqual({ status: "done", itemCount: 0, deletedFaceIds: new Set() });
    expect(read()).toEqual(before);
  });

  it("deletes items that are marked as deleted", async () => {
    add("item-a", "D:\\Photos\\a.jpg");
    run(`UPDATE media_items SET deleted_at = ?`, NOW);
    run(`UPDATE media_item_sources SET status = 'deleted'`);
    run(`UPDATE fs_objects SET deleted_at = ?`, NOW);
    expect(await forget("D:\\Photos")).toMatchObject({ status: "done", itemCount: 1 });
    expect([...all(`SELECT id FROM media_items`), ...all(`SELECT id FROM fs_objects`)]).toEqual([]);
  });

  it("keeps an item whole while it has an active file outside, and only then", async () => {
    add("item-a", "D:\\Photos\\a.jpg");
    addSource("item-a", "E:\\Copy\\a.jpg");
    add("item-b", "D:\\Photos\\b.jpg");
    addSource("item-b", "E:\\Copy\\b.jpg", "deleted");
    add("item-c", "D:\\Photos\\c.jpg");
    addSource("item-c", "D:\\Photos\\Keep\\c.jpg");
    const before = read();
    expect(count("D:\\Photos", ["D:\\Photos\\Keep"])).toBe(1);
    expect(await forget("D:\\Photos", ["D:\\Photos\\Keep"])).toMatchObject({ status: "done", itemCount: 1 });
    const expected = without(before, ["item-b"], ["D:\\Photos"]);
    expected.media_item_sources = expected.media_item_sources.filter((row) => row.media_item_id !== "item-b");
    expect(read()).toEqual(expected);
  });

  it("deletes rows of the folder that belong to no item in it", async () => {
    add("item-out", "E:\\Copy\\x.jpg", { strongHash: "same" });
    const before = read();
    addSource("item-out", "D:\\Photos\\x.jpg");
    addFsObject("lost-1", "D:\\Photos\\x.jpg", "same");
    addFsObject("lost-2", "D:\\Photos\\sub\\lost.jpg");
    insertTestRow(client.getDesktopDatabase(), "media_item_sources", {
      id: "lost-source",
      library_id: LIBRARY_ID,
      media_item_id: "gone-long-ago",
      source_path: "D:\\Photos\\old.jpg",
      created_at: NOW,
      updated_at: NOW,
    });
    // The lost file and the one outside are a duplicate group, which must be dissolved.
    run(`UPDATE fs_objects SET duplicate_group_id = 'dup:same' WHERE strong_hash = 'same'`);
    run(`UPDATE media_items SET duplicate_group_id = 'dup:same'`);
    insertFolderRows(client.getDesktopDatabase(), "D:\\Photos\\empty");
    // Of the parent only the summary goes.
    insertFolderRows(client.getDesktopDatabase(), "D:\\");
    run(`DELETE FROM folder_analysis_status WHERE folder_path = 'D:\\'`);
    run(`DELETE FROM folder_quick_scan_snapshot WHERE folder_path = 'D:\\'`);
    expect(await forget("D:\\Photos")).toMatchObject({ status: "done", itemCount: 0 });
    expect(read()).toEqual(before);
  });

  it("deletes more than 400 lost paths", async () => {
    client.getDesktopDatabase().transaction(() => {
      for (let index = 0; index < 401; index += 1) addFsObject(`lost-${index}`, `D:\\Photos\\${index}.jpg`);
    })();
    await forget("D:\\Photos");
    expect(all(`SELECT id FROM fs_objects`)).toEqual([]);
  });

  it("computes persons again, and leaves a person without faces only the name", async () => {
    add("item-a", "D:\\Photos\\a.jpg", { personId: "person-both" });
    add("item-b", "E:\\Other\\b.jpg", { personId: "person-both" });
    add("item-c", "D:\\Photos\\c.jpg", { personId: "person-inside" });
    add("item-d", "E:\\Other\\d.jpg", { personId: "person-outside" });
    run(`UPDATE media_face_instances SET embedding_json = '[0,1,0]' WHERE id = 'item-a-face-named'`);
    faces.recomputeAndStoreCentroid("person-both", "test", 3);
    // The person from inside the folder is also suggested for a file that stays.
    run(
      `INSERT INTO media_item_person_suggestions (library_id, media_item_id, tag_id, best_similarity, updated_at)
       VALUES (?, 'item-d', 'person-inside', 0.7, '')`,
      LIBRARY_ID,
    );
    const outside = all(`SELECT * FROM person_centroids WHERE tag_id = 'person-outside'`);
    const names = all(`SELECT * FROM media_tags ORDER BY id`);

    await forget("D:\\Photos");
    expect(all(`SELECT tag_id, centroid_json, sample_count, similar_untagged_face_count AS cnt, embedding_model
                FROM person_centroids WHERE tag_id = 'person-both'`)).toEqual([
      { tag_id: "person-both", centroid_json: "[1,0,0]", sample_count: 1, cnt: 1, embedding_model: "test" },
    ]);
    expect(all(`SELECT tag_id FROM person_centroids WHERE tag_id = 'person-inside'`)).toEqual([]);
    expect(all(`SELECT media_item_id AS item, tag_id AS tag FROM media_item_person_suggestions ORDER BY 1`)).toEqual([
      { item: "item-b", tag: "person-both" },
      { item: "item-d", tag: "person-outside" },
    ]);
    expect(all(`SELECT * FROM person_centroids WHERE tag_id = 'person-outside'`)).toEqual(outside);
    expect(all(`SELECT * FROM media_tags ORDER BY id`)).toEqual(names);
  });

  it("works in batches of 50, reports each and lets other code run in between", async () => {
    addMany(120, "D:\\Photos");
    let ticks = 0;
    let running = true;
    const tick = (): void => {
      ticks += 1;
      if (running) setImmediate(tick);
    };
    setImmediate(tick);
    const seen: Array<{ deletedCount: number; totalCount: number; ticks: number }> = [];
    const outcome = await forget("D:\\Photos", [], {
      onProgress: (progress) => seen.push({ ...progress, ticks }),
    });
    running = false;
    expect(outcome).toMatchObject({ status: "done", itemCount: 120 });
    expect(seen.map(({ deletedCount, totalCount }) => [deletedCount, totalCount])).toEqual([
      [50, 120],
      [100, 120],
      [119, 120],
      [120, 120],
    ]);
    expect(seen[1].ticks).toBeGreaterThan(seen[0].ticks);
    expect(seen[2].ticks).toBeGreaterThan(seen[1].ticks);
  });

  it("changes nothing when the running work does not stop", async () => {
    add("item-a", "D:\\Photos\\a.jpg");
    const before = read();
    expect(await forget("D:\\Photos", [], { beforeRound: async () => false })).toEqual({
      status: "work-not-stopped",
      itemCount: 0,
      deletedFaceIds: new Set(),
    });
    expect(read()).toEqual(before);
  });

  describe("when the library changes between two batches", () => {
    /** Runs `change` once, after the first batch. */
    const forgetWith = (change: () => void): Promise<ForgetFolderOutcome> => {
      let done = false;
      return forget("D:\\Photos", [], {
        onProgress: () => {
          if (!done) change();
          done = true;
        },
      });
    };
    /** The last item is in the second batch. */
    const LAST = "item-last";

    beforeEach(() => {
      addMany(60, "D:\\Photos");
      add(LAST, "D:\\Photos\\zz.jpg");
    });

    it("keeps an item that moved out of the folder", async () => {
      let before!: Tables;
      const outcome = await forgetWith(() => {
        for (const [table, column] of [["media_items", "source_path"], ["media_item_sources", "source_path"], ["fs_objects", "current_path"]]) {
          run(`UPDATE ${table} SET ${column} = 'E:\\Moved\\zz.jpg' WHERE ${column} = 'D:\\Photos\\zz.jpg'`);
        }
        before = read();
      });
      expect(outcome).toMatchObject({ status: "done", itemCount: 60 });
      const rowsOfLast = (tables: Tables): unknown[] =>
        Object.values(tables).flat().filter((row) => JSON.stringify(row).includes(LAST) || JSON.stringify(row).includes('"person-last"'));
      expect(rowsOfLast(read())).toEqual(rowsOfLast(before));
      expect(rowsOfLast(before).length).toBeGreaterThan(15);
    });

    it("keeps an item that got a second file outside", async () => {
      const outcome = await forgetWith(() => addSource(LAST, "E:\\Copy\\zz.jpg"));
      expect(outcome).toMatchObject({ status: "done", itemCount: 60 });
      expect(all(`SELECT id FROM media_items`)).toEqual([{ id: LAST }]);
      expect(all(`SELECT current_path AS path FROM fs_objects`)).toEqual([{ path: "D:\\Photos\\zz.jpg" }]);
    });

    it("does not count an item that is gone already", async () => {
      expect(await forgetWith(() => run(`DELETE FROM media_items WHERE id = ?`, LAST))).toMatchObject({
        status: "done",
        itemCount: 60,
      });
    });

    it("deletes an added item in the next round", async () => {
      const outcome = await forgetWith(() => add("item-new", "D:\\Photos\\new\\new.jpg"));
      expect(outcome).toMatchObject({ status: "done", itemCount: 62 });
      expect(all(`SELECT id FROM media_items`)).toEqual([]);
      expect(all(`SELECT folder_path FROM folder_analysis_status`)).toEqual([]);
    });

    it("deletes rows that were written for an item after its batch", async () => {
      const outcome = await forgetWith(() => {
        const owned = { library_id: LIBRARY_ID, media_item_id: "many-0." };
        insertTestRow(client.getDesktopDatabase(), "media_items_fts", { ...owned, title: "late" });
        insertTestRow(client.getDesktopDatabase(), "media_face_instances", {
          id: "late-face",
          ...owned,
          source: "auto",
          created_at: NOW,
          updated_at: NOW,
        });
        insertTestRow(client.getDesktopDatabase(), "sync_operation_log", {
          operation_id: "late-log",
          library_id: LIBRARY_ID,
          media_id: "many-0.",
          operation_type: "media.upsert",
          occurred_at: NOW,
          payload_json: "{}",
          created_at: NOW,
        });
      });
      expect(outcome).toMatchObject({ status: "done", itemCount: 61 });
      expect(outcome.deletedFaceIds.has("late-face")).toBe(true);
      expect(all(`SELECT media_item_id FROM media_items_fts`)).toEqual([]);
      expect(all(`SELECT id FROM media_face_instances`)).toEqual([]);
      expect(all(`SELECT operation_id FROM sync_operation_log WHERE sync_status = 'pending'`)).toEqual([]);
    });
  });

  it("stops as incomplete when every round finds a new item", async () => {
    add("item-start", "D:\\Photos\\start.jpg");
    let rounds = 0;
    const outcome = await forget("D:\\Photos", [], {
      beforeRound: async () => {
        rounds += 1;
        return true;
      },
      onProgress: () => add(`new-${rounds}.`, `D:\\Photos\\new-${rounds}.jpg`),
    });
    expect(outcome).toMatchObject({ status: "incomplete", itemCount: 3 });
    // The caller deletes the pictures of these faces, although the deletion did not finish.
    expect(outcome.deletedFaceIds).toContain("item-start-face-named");
    expect(outcome.deletedFaceIds.size).toBe(6);
    expect(rounds).toBe(4);
    expect(count("D:\\Photos")).toBe(1);
  });

  it("deletes an item that comes back while the last parts run", async () => {
    add("item-start", "D:\\Photos\\start.jpg");
    let calls = 0;
    const outcome = await forget("D:\\Photos", [], {
      beforeRound: async () => {
        calls += 1;
        // Call 2 follows the items, call 3 the last parts. The stopped work saved one more item before it ended.
        if (calls === 3) add("item-back", "D:\\Photos\\start.jpg");
        return true;
      },
    });
    expect(outcome).toMatchObject({ status: "done", itemCount: 2 });
    expect(calls).toBe(5);
    expect(count("D:\\Photos")).toBe(0);
    expect(all(`SELECT folder_path FROM folder_analysis_status`)).toEqual([]);
  });

  it("is not done when the work does not stop at the very end", async () => {
    add("item-start", "D:\\Photos\\start.jpg");
    let calls = 0;
    const outcome = await forget("D:\\Photos", [], { beforeRound: async () => (calls += 1) < 3 });
    expect(outcome).toMatchObject({ status: "work-not-stopped", itemCount: 1 });
    expect(outcome.deletedFaceIds.size).toBe(2);
  });

  it("deletes the file identity of a second path in the folder with the item", async () => {
    add("item-a", "D:\\Photos\\a.jpg");
    addSource("item-a", "D:\\Photos\\copy.jpg");
    addFsObject("second", "D:\\Photos\\copy.jpg");
    let left: unknown[] = [{}];
    await forget("D:\\Photos", [], { onProgress: () => (left = all(`SELECT id FROM fs_objects`)) });
    expect(left).toEqual([]);
  });

  it("touches no file, and a new scan finds the photo as a new one", async () => {
    const { observeFiles } = await import("./file-identity");
    const { upsertMediaItemFromFilePath } = await import("./media-item-metadata");
    const folder = path.join(tmpDir, "files");
    fs.mkdirSync(path.join(folder, "sub"), { recursive: true });
    const photo = path.join(folder, "photo.jpg");
    fs.copyFileSync(PHOTO, photo);
    for (const name of ["photo.jpg.xmp", "video.mp4", "sub/notes.json"]) fs.writeFileSync(path.join(folder, name), `content of ${name}`);
    const readFiles = (): unknown[] =>
      (fs.readdirSync(folder, { recursive: true }) as string[]).sort().map((name) => {
        const stat = fs.statSync(path.join(folder, name));
        const content = stat.isFile() ? fs.readFileSync(path.join(folder, name), "base64") : null;
        return { name, size: stat.size, mtime: stat.mtimeMs, ctime: stat.ctimeMs, birth: stat.birthtimeMs, content };
      });
    const files = readFiles();
    expect(files).toHaveLength(5);

    add("item-old", photo, { searchWord: "lighthouse" });
    add("item-video", path.join(folder, "video.mp4"));
    expect(await forget(folder)).toMatchObject({ status: "done", itemCount: 2 });
    expect(readFiles()).toEqual(files);

    await observeFiles([photo], folder);
    expect(await upsertMediaItemFromFilePath({ filePath: photo })).toMatchObject({ status: "created" });
    expect(count(folder)).toBe(1);
    expect(all(`SELECT id FROM media_items WHERE id LIKE 'item-%'`)).toEqual([]);
    expect(all(`SELECT star_rating, duplicate_group_id FROM media_items WHERE star_rating = 4 OR duplicate_group_id IS NOT NULL`)).toEqual([]);
    for (const table of ["media_face_instances", "media_album_items", "media_embeddings", "media_item_tags"]) {
      expect(all(`SELECT * FROM ${table}`), table).toEqual([]);
    }
    expect(all(`SELECT * FROM media_items_fts WHERE media_items_fts MATCH 'lighthouse'`)).toEqual([]);
  });
});
