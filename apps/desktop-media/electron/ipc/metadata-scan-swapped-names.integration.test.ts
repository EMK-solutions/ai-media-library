/** Photos must keep their own entry when files take each other's names. Skipped when better-sqlite3 cannot load. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MetadataScanProgressEvent } from "../../src/shared/ipc";

const root = vi.hoisted(() => ({ path: "", hasFileIds: true, beforeReading: (_filePath: string): void => undefined }));
vi.mock("electron", () => ({
  app: { getPath: () => root.path, isPackaged: false },
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { handle: () => undefined },
  powerSaveBlocker: { start: () => 1, stop: () => undefined, isStarted: () => false },
}));
vi.mock("../lib/file-stats", async (importOriginal) => {
  const original = await importOriginal<typeof import("../lib/file-stats")>();
  return {
    ...original,
    readFileStats: async (filePath: string) => {
      root.beforeReading(filePath);
      const stats = await original.readFileStats(filePath);
      return root.hasFileIds ? stats : { ...stats, osFileId: null };
    },
  };
});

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

/** Only its start, with the capture time, to keep the scans fast. */
const PHOTO = fs.readFileSync(path.join(__dirname, "../../test-assets/e2e-photos/face-detect-sample-01.jpg")).subarray(0, 100_000);
const LARGE = 129 * 1024 * 1024;

let client!: typeof import("../db/client");
let rating!: typeof import("../db/media-item-star-rating-update");
let handlers!: typeof import("./metadata-scan-handlers");
let incremental!: typeof import("../lib/folder-tree-quick-scan-incremental-metadata");

describe.skipIf(!canOpenSqlite())("scans after files took each other's names", () => {
  let photos = "";
  let clock = 1_700_000_000;
  /** What the last scan reported. */
  let moves: string[] = [];

  beforeAll(async () => {
    client = await import("../db/client");
    rating = await import("../db/media-item-star-rating-update");
    handlers = await import("./metadata-scan-handlers");
    incremental = await import("../lib/folder-tree-quick-scan-incremental-metadata");
  });

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    client.__closeDesktopDatabaseForTesting();
    root.path = fs.mkdtempSync(path.join(os.tmpdir(), "emk-swap-"));
    root.hasFileIds = true;
    root.beforeReading = () => undefined;
    photos = path.join(root.path, "photos");
    fs.mkdirSync(photos);
    client.initDesktopDatabase(root.path);
  });

  afterEach(() => {
    client.__closeDesktopDatabaseForTesting();
    fs.rmSync(root.path, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  const at = (name: string): string => path.join(photos, name);
  /** Another photo for each text. `takenWith` has the same capture time: the photo before an edit, or one of a burst. */
  const write = (name: string, content: string, takenWith: string | null = content): void => {
    const minute = String((takenWith ?? "").charCodeAt(0) % 60).padStart(2, "0");
    const taken = takenWith === null ? "0000:00:00 00:00" : `2018:09:09 15:${minute}`;
    const photo = PHOTO.toString("latin1").replaceAll("2018:09:09 15:25", taken);
    fs.mkdirSync(path.dirname(at(name)), { recursive: true });
    // As with real photos, only versions of the same one have nearly the same size.
    const padding = Buffer.alloc((takenWith ?? content).charCodeAt(0) * 70_000);
    fs.writeFileSync(at(name), Buffer.concat([Buffer.from(photo, "latin1"), padding, Buffer.from(content)]));
    clock += 60;
    fs.utimesSync(at(name), clock, clock);
  };
  const writeLarge = (name: string): void => {
    fs.writeFileSync(at(name), "");
    fs.truncateSync(at(name), LARGE);
    clock += 60;
    fs.utimesSync(at(name), clock, clock);
  };
  const rename = (from: string, to: string): void => fs.renameSync(at(from), at(to));
  const rate = async (ratings: Record<string, number>): Promise<void> => {
    for (const [name, starRating] of Object.entries(ratings)) {
      await rating.updateMediaItemStarRatingInDb({ sourcePath: at(name), starRating });
    }
  };
  const removed = (events: MetadataScanProgressEvent[]): string[] => {
    moves = events
      .flatMap((event) => (event.type === "job-completed" ? (event.pathMoves ?? []) : []))
      .map((move) => `${path.basename(move.previousPath)} > ${path.basename(move.newPath)}`);
    return events
      .flatMap((event) => (event.type === "job-completed" ? event.filesDeleted : []))
      .map((deleted) => path.basename(deleted.sourcePath));
  };
  const scan = async (scope: "full" | "changes" | "opened" = "full", folder = photos): Promise<string[]> => {
    const events: MetadataScanProgressEvent[] = [];
    const onProgressEvent = (event: MetadataScanProgressEvent): unknown => events.push(event);
    if (scope !== "changes") {
      await handlers.runMetadataScanJob({ folderPath: folder, recursive: scope === "full", onProgressEvent });
      return removed(events);
    }
    const plan = await incremental.buildIncrementalMetadataScanPlan({ rootFolderPath: folder, movedMatchMode: "name-size" });
    await handlers.runMetadataScanJob({
      onProgressEvent,
      folderPath: folder,
      recursive: true,
      knownCatalogEntries: plan.knownCatalogEntries,
      incrementalReconcileObservedByFolder: plan.incrementalReconcileObservedByFolder,
      catalogMoves: plan.catalogMoves,
      diskPathsForRename: plan.diskPaths,
      skipFolderSubtreeAnalysisPrune: true,
    });
    return removed(events);
  };
  const correctTime = (name: string): void => {
    const photo = fs.readFileSync(at(name)).toString("latin1").replaceAll("2018:09:09", "2018:09:10");
    // Some programs also drop or rewrite other data, up to 44 KB in real photos.
    fs.writeFileSync(at(name), Buffer.concat([Buffer.from(photo, "latin1"), Buffer.alloc(44_000)]));
    clock += 60;
    fs.utimesSync(at(name), clock, clock);
  };
  const putInAlbum = (name: string, album = "album"): void => {
    client
      .getDesktopDatabase()
      .prepare(
        `INSERT INTO media_album_items (id, library_id, media_album_id, media_item_id, created_at)
         SELECT ? || id, library_id, ?, id, created_at FROM media_items WHERE source_path = ?`,
      )
      .run(album, album, at(name));
  };
  const inAlbum = (): string[] =>
    (
      client
        .getDesktopDatabase()
        .prepare(
          `SELECT m.source_path AS p FROM media_album_items a JOIN media_items m ON m.id = a.media_item_id
           WHERE m.deleted_at IS NULL`,
        )
        .all() as Array<{ p: string }>
    ).map(({ p }) => path.basename(p));
  const stars = (): Record<string, number | null> =>
    Object.fromEntries(
      (
        client
          .getDesktopDatabase()
          .prepare(`SELECT source_path AS p, star_rating AS s FROM media_items WHERE deleted_at IS NULL ORDER BY p`)
          .all() as Array<{ p: string; s: number | null }>
      ).map(({ p, s }) => [path.relative(photos, p).split(path.sep).join("/"), s || null]),
    );

  describe.each([
    ["full", true],
    ["changes", true],
    ["full", false],
    ["changes", false],
  ] as const)("%s scan, drive gives file IDs: %s", (scope, hasFileIds) => {
    beforeEach(() => {
      root.hasFileIds = hasFileIds;
    });

    it("a photo gets the name of a deleted one", async () => {
      ["1", "2", "3", "4"].forEach((n) => write(`${n}.jpg`, n));
      await scan();
      await rate({ "2.jpg": 2, "3.jpg": 3, "4.jpg": 4 });
      fs.rmSync(at("2.jpg"));
      rename("3.jpg", "2.jpg");
      rename("4.jpg", "3.jpg");
      expect(await scan(scope)).toEqual(["2.jpg"]);
      expect(stars()).toEqual({ "1.jpg": null, "2.jpg": 3, "3.jpg": 4 });
      await scan(scope);
      expect(stars()).toEqual({ "1.jpg": null, "2.jpg": 3, "3.jpg": 4 });
    });

    it("the deleted photo comes back with its rating", async () => {
      ["1", "2"].forEach((n) => write(`${n}.jpg`, n));
      await scan();
      await rate({ "1.jpg": 1, "2.jpg": 2 });
      fs.renameSync(at("1.jpg"), path.join(root.path, "trash.jpg"));
      rename("2.jpg", "1.jpg");
      await scan(scope);
      expect(stars()).toEqual({ "1.jpg": 2 });
      fs.renameSync(path.join(root.path, "trash.jpg"), at("9.jpg"));
      await scan(scope);
      expect(stars()).toEqual({ "1.jpg": 2, "9.jpg": 1 });
    });

    it("a photo of the same second gets the name of one that was removed before", async () => {
      ["1", "2"].forEach((n) => write(`${n}.jpg`, n, "1"));
      await scan();
      await rate({ "1.jpg": 1, "2.jpg": 2 });
      fs.rmSync(at("1.jpg"));
      await scan(scope);
      rename("2.jpg", "1.jpg");
      await scan(scope);
      expect(stars()).toEqual({ "1.jpg": 2 });
    });

    it("two photos swap names", async () => {
      ["1", "2"].forEach((n) => write(`${n}.jpg`, n));
      await scan();
      await rate({ "1.jpg": 1, "2.jpg": 2 });
      rename("1.jpg", "x");
      rename("2.jpg", "1.jpg");
      rename("x", "2.jpg");
      expect(await scan(scope)).toEqual([]);
      expect(stars()).toEqual({ "1.jpg": 2, "2.jpg": 1 });
    });

    it("two photos swap names while a scan has read only one of them", async () => {
      ["1", "2"].forEach((n) => write(`${n}.jpg`, n));
      await scan();
      await rate({ "1.jpg": 1, "2.jpg": 2 });
      // So that a scan for changes only reads them too.
      ["1.jpg", "2.jpg"].forEach((n) => fs.utimesSync(at(n), (clock += 60), clock));
      root.beforeReading = (filePath) => {
        if (filePath !== at("2.jpg")) return;
        root.beforeReading = () => undefined;
        rename("1.jpg", "x");
        rename("2.jpg", "1.jpg");
        rename("x", "2.jpg");
      };
      await scan(scope);
      await scan(scope);
      expect(stars()).toEqual({ "1.jpg": 2, "2.jpg": 1 });
    });

    it("photos move up by one because a new one is put between them", async () => {
      ["1", "2", "3"].forEach((n) => write(`${n}.jpg`, n));
      await scan();
      await rate({ "1.jpg": 1, "2.jpg": 2, "3.jpg": 3 });
      rename("3.jpg", "4.jpg");
      rename("2.jpg", "3.jpg");
      write("2.jpg", "z");
      await scan(scope);
      expect(stars()).toEqual({ "1.jpg": 1, "2.jpg": null, "3.jpg": 2, "4.jpg": 3 });
    });

    it("a photo from another folder replaces one", async () => {
      write("a/1.jpg", "1");
      write("b/2.jpg", "2");
      await scan();
      await rate({ "a/1.jpg": 1, "b/2.jpg": 2 });
      fs.rmSync(at("a/1.jpg"));
      rename("b/2.jpg", "a/1.jpg");
      await scan(scope, at("a"));
      expect(stars()["a/1.jpg"]).toBe(2);
    });

    it("a photo is edited in place", async () => {
      ["1", "2"].forEach((n) => write(`${n}.jpg`, n));
      await scan();
      await rate({ "1.jpg": 1, "2.jpg": 2 });
      write("1.jpg", "edited", "1");
      await scan(scope);
      expect(stars()).toEqual({ "1.jpg": 1, "2.jpg": 2 });
    });

    it("a photo is copied and then edited", async () => {
      write("1.jpg", "1");
      write("2.jpg", "2");
      await scan();
      await rate({ "1.jpg": 5, "2.jpg": 2 });
      fs.copyFileSync(at("1.jpg"), at("1 - Copy.jpg"));
      fs.copyFileSync(at("2.jpg"), at("untouched.jpg"));
      write("1.jpg", "edited", "1");
      write("2.jpg", "edited too", "2");
      await scan(scope);
      expect(stars()).toMatchObject({ "1.jpg": 5, "2.jpg": 2 });
    });

    it("photos of two folders swap names and only one folder is scanned", async () => {
      ["1", "2", "3"].forEach((n) => write(`${n}/${n}.jpg`, n));
      await scan();
      await rate({ "1/1.jpg": 1, "2/2.jpg": 2, "3/3.jpg": 3 });
      rename("1/1.jpg", "x");
      rename("2/2.jpg", "1/1.jpg");
      rename("3/3.jpg", "2/2.jpg");
      rename("x", "3/3.jpg");
      await scan(scope, at("1"));
      expect(stars()).toEqual({ "1/1.jpg": 2, "2/2.jpg": 3, "3/3.jpg": 1 });
      await scan(scope);
      expect(stars()).toEqual({ "1/1.jpg": 2, "2/2.jpg": 3, "3/3.jpg": 1 });
    });

    it("a photo moves into the scanned folder and another one takes its old name", async () => {
      write("1/1.jpg", "1");
      write("2/2.jpg", "2");
      await scan();
      await rate({ "1/1.jpg": 1, "2/2.jpg": 2 });
      rename("2/2.jpg", "1/8.jpg");
      rename("1/1.jpg", "2/2.jpg");
      await scan(scope, at("1"));
      expect(stars()["1/8.jpg"]).toBe(2);
      await scan(scope);
      expect(stars()).toEqual({ "1/8.jpg": 2, "2/2.jpg": 1 });
    });

    it("an edited copy replaces the original", async () => {
      write("1.jpg", "1");
      write("1-edited.jpg", "2", "1");
      await scan();
      await rate({ "1.jpg": 5 });
      fs.rmSync(at("1.jpg"));
      rename("1-edited.jpg", "1.jpg");
      await scan(scope);
      expect(stars()).toEqual({ "1.jpg": 5 });
    });

    it("a photo is replaced by a copy of another one that is still there", async () => {
      ["1", "2"].forEach((n) => write(`${n}.jpg`, n));
      await scan();
      await rate({ "1.jpg": 1, "2.jpg": 2 });
      write("1.jpg", "2");
      await scan(scope);
      expect(stars()["2.jpg"]).toBe(2);
    });

    it("a photo is replaced by a copy from a subfolder, and only the folder itself is opened", async () => {
      write("a.jpg", "1");
      write("originals/a.jpg", "2");
      await scan();
      await rate({ "a.jpg": 4, "originals/a.jpg": 5 });
      fs.copyFileSync(at("originals/a.jpg"), at("a.jpg"));
      await scan("opened");
      expect(stars()).toEqual({ "a.jpg": 4, "originals/a.jpg": 5 });
    });

    it.each(["scan-edited.png", "export/scan.png", "scan - Copy.png"])(
      "a picture without a capture time is replaced by %s",
      async (copy) => {
        write("scan.png", "1", null);
        write(copy, "2", null);
        await scan();
        await rate({ "scan.png": 5 });
        fs.rmSync(at("scan.png"));
        rename(copy, "scan.png");
        await scan(scope);
        expect(stars()).toEqual({ "scan.png": 5 });
      },
    );

    it("a picture without a capture time is copied under another name and then edited", async () => {
      write("scan.png", "1", null);
      await scan();
      await rate({ "scan.png": 5 });
      fs.copyFileSync(at("scan.png"), at("old version.png"));
      write("scan.png", "edited", null);
      await scan(scope);
      expect(stars()["scan.png"]).toBe(5);
    });

    it.each([
      ["p.jpg", "p-edited.jpg"],
      ["p.jpg", "backup.jpg"],
      ["IMG_1.jpg", "IMG_E1.jpg"],
    ])("%s in an album is replaced by %s", async (original, copy) => {
      write(original, "1");
      write(copy, "2", "1");
      await scan();
      putInAlbum(original);
      await rate({ [copy]: 4 });
      fs.rmSync(at(original));
      rename(copy, original);
      await scan(scope);
      expect(inAlbum()).toEqual([original]);
      expect(stars()).toEqual({ [original]: 4 });
    });

    it.each(["backup/x.jpg", "x - Copy.jpg", "old.jpg"])("a photo is copied to %s and its time corrected", async (copy) => {
      write("x.jpg", "1");
      await scan();
      await rate({ "x.jpg": 5 });
      putInAlbum("x.jpg");
      fs.mkdirSync(path.dirname(at(copy)), { recursive: true });
      fs.copyFileSync(at("x.jpg"), at(copy));
      correctTime("x.jpg");
      await scan(scope);
      expect(stars()["x.jpg"]).toBe(5);
      expect(inAlbum()).toEqual(["x.jpg"]);
    });

    it("a photo is replaced by an unrated copy with a corrected time", async () => {
      write("x.jpg", "1");
      write("export/x.jpg", "2", "1");
      correctTime("export/x.jpg");
      await scan();
      await rate({ "x.jpg": 5 });
      putInAlbum("x.jpg");
      fs.rmSync(at("x.jpg"));
      rename("export/x.jpg", "x.jpg");
      await scan(scope);
      expect([stars(), inAlbum()]).toEqual([{ "x.jpg": 5 }, ["x.jpg"]]);
    });

    it("a rated copy in an album gets the name of a photo that was removed long ago", async () => {
      write("p.jpg", "1");
      write("p-edited.jpg", "2", "1");
      await scan();
      await rate({ "p.jpg": 1, "p-edited.jpg": 4 });
      putInAlbum("p.jpg", "one");
      putInAlbum("p-edited.jpg", "two");
      fs.rmSync(at("p.jpg"));
      await scan(scope);
      rename("p-edited.jpg", "p.jpg");
      await scan(scope);
      expect([stars(), inAlbum()]).toEqual([{ "p.jpg": 4 }, ["p.jpg"]]);
    });

    it.each([false, true])("the albums of a photo and its edited copy are joined, original has a person: %s", async (named) => {
      write("p.jpg", "1");
      write("p-edited.jpg", "2", "1");
      await scan();
      await rate({ "p-edited.jpg": 4 });
      const db = client.getDesktopDatabase();
      db.prepare(`UPDATE media_items SET star_rating = 5, star_rating_origin = 'file' WHERE source_path = ?`).run(at("p.jpg"));
      if (named) {
        db.prepare(
          `INSERT INTO media_face_instances (id, library_id, media_item_id, tag_id, source, created_at, updated_at)
           SELECT 'face', library_id, id, 'person', 'manual', created_at, created_at FROM media_items WHERE source_path = ?`,
        ).run(at("p.jpg"));
      }
      putInAlbum("p.jpg", "one");
      putInAlbum("p-edited.jpg", "two");
      fs.rmSync(at("p.jpg"));
      rename("p-edited.jpg", "p.jpg");
      await scan(scope);
      expect([stars(), inAlbum()]).toEqual([{ "p.jpg": 4 }, ["p.jpg", "p.jpg"]]);
      const people = db
        .prepare(`SELECT 1 FROM media_face_instances f JOIN media_items m ON m.id = f.media_item_id WHERE m.deleted_at IS NULL AND f.tag_id IS NOT NULL`)
        .all();
      expect(people).toHaveLength(named ? 1 : 0);
    });

    it("a photo from a subfolder is copied, and only the folder itself is opened", async () => {
      write("originals/a.jpg", "2");
      write("b.jpg", "1");
      await scan();
      await rate({ "originals/a.jpg": 5 });
      fs.copyFileSync(at("originals/a.jpg"), at("a.jpg"));
      await scan("opened");
      expect(stars()["originals/a.jpg"]).toBe(5);
    });

    it("a new photo is put before others whose names get a number", async () => {
      write("t.jpg", "1");
      await scan();
      await rate({ "t.jpg": 5 });
      rename("t.jpg", "t-1.jpg");
      write("t.jpg", "2");
      await scan(scope);
      expect(stars()).toEqual({ "t.jpg": null, "t-1.jpg": 5 });
    });

    it("a small and a large video swap names, and the scan reports it", async () => {
      write("small.mp4", "1");
      writeLarge("large.mp4");
      await scan();
      await rate({ "small.mp4": 1, "large.mp4": 5 });
      rename("small.mp4", "x");
      rename("large.mp4", "small.mp4");
      rename("x", "large.mp4");
      moves = [];
      await scan(scope);
      expect(stars()).toEqual({ "small.mp4": 5, "large.mp4": 1 });
      expect(moves.sort()).toEqual(["large.mp4 > small.mp4", "small.mp4 > large.mp4"]);
    });

    it("large videos swap names, and one that was missing comes back under another name", async () => {
      writeLarge("1.mp4");
      writeLarge("2.mp4");
      await scan();
      await rate({ "1.mp4": 1, "2.mp4": 2 });
      rename("1.mp4", "x");
      rename("2.mp4", "1.mp4");
      rename("x", "2.mp4");
      await scan(scope);
      expect(stars()).toEqual({ "1.mp4": 2, "2.mp4": 1 });
      fs.renameSync(at("1.mp4"), path.join(root.path, "trash.mp4"));
      await scan(scope);
      expect(stars()).toEqual({ "2.mp4": 1 });
      fs.renameSync(path.join(root.path, "trash.mp4"), at("9.mp4"));
      await scan(scope);
      expect(stars()).toEqual({ "2.mp4": 1, "9.mp4": 2 });
    }, 60_000);
  });
});
