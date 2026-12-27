/** Ratings made in the app must survive every scan. Skipped when better-sqlite3 cannot load. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const fileRating = vi.hoisted(() => ({ value: null as number | null, isReadable: true }));

vi.mock("@emk/media-metadata-core", async (importOriginal) => {
  const original = await importOriginal<typeof import("@emk/media-metadata-core")>();
  return {
    ...original,
    parseExifMetadataFromExpandedTags: (...args: Parameters<typeof original.parseExifMetadataFromExpandedTags>) => {
      if (!fileRating.isReadable) throw new Error("damaged");
      return { ...original.parseExifMetadataFromExpandedTags(...args), starRating: fileRating.value };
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

const PHOTO = path.join(__dirname, "../../test-assets/e2e-photos/face-detect-sample-01.jpg");

let client!: typeof import("./client");
let identity!: typeof import("./file-identity");
let metadata!: typeof import("./media-item-metadata");
let reconciliation!: typeof import("./media-item-reconciliation");
let rating!: typeof import("./media-item-star-rating-update");
let review!: typeof import("./star-rating-review");

describe.skipIf(!canOpenSqlite())("ratings made in the app", () => {
  let root = "";
  let photo = "";
  let clock = 1_700_000_000;

  beforeAll(async () => {
    client = await import("./client");
    identity = await import("./file-identity");
    metadata = await import("./media-item-metadata");
    reconciliation = await import("./media-item-reconciliation");
    rating = await import("./media-item-star-rating-update");
    review = await import("./star-rating-review");
  });

  beforeEach(() => {
    client.__closeDesktopDatabaseForTesting();
    root = fs.mkdtempSync(path.join(os.tmpdir(), "emk-ratings-"));
    fs.mkdirSync(path.join(root, "photos"));
    photo = path.join(root, "photos", "photo.jpg");
    fs.copyFileSync(PHOTO, photo);
    fileRating.value = null;
    fileRating.isReadable = true;
    client.initDesktopDatabase(root);
  });

  afterEach(() => {
    client.__closeDesktopDatabaseForTesting();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const observe = (): Promise<unknown> =>
    identity.observeFiles([photo], path.dirname(photo), undefined, undefined, undefined, undefined, true);
  /** A scan of its folder that finds the photo missing. */
  const scanMissing = async (): Promise<void> => {
    await identity.observeFiles([], path.dirname(photo));
    reconciliation.reconcileFolder(path.dirname(photo), new Set());
  };
  const scan = async (): Promise<{ status: string; hasRatingConflict?: boolean }> => {
    await observe();
    return metadata.upsertMediaItemFromFilePath({
      filePath: photo,
      observedState: identity.getObservedFileStateByPaths([photo])[photo],
    });
  };
  /** Another program saves the file, with this rating. */
  const editOutside = (stars: number | null): void => {
    fileRating.value = stars;
    clock += 60;
    fs.utimesSync(photo, clock, clock);
  };
  const rate = (starRating: number): Promise<unknown> =>
    rating.updateMediaItemStarRatingInDb({ sourcePath: photo, starRating });
  const stars = (): number | null =>
    (
      client.getDesktopDatabase().prepare(`SELECT star_rating FROM media_items WHERE source_path = ?`).get(photo) as {
        star_rating: number | null;
      }
    ).star_rating;
  const listed = (): unknown[] =>
    review.listStarRatingReviews().items.map(({ reason, appRating, fileRating: found }) => [reason, appRating, found]);
  /** As an older version left it: without knowing who made the rating. */
  const forgetOrigin = (): void => {
    client
      .getDesktopDatabase()
      .prepare(`UPDATE media_items SET star_rating_origin = NULL, file_star_rating = NULL, star_rating_review = NULL`)
      .run();
  };

  it("stay when the file changes, without asking", async () => {
    await scan();
    await rate(4);
    editOutside(null);
    expect((await scan()).status).toBe("updated");
    expect(stars()).toBe(4);
    expect(listed()).toEqual([]);
  });

  it("stay when all files are read again after an update of the app", async () => {
    await scan();
    await rate(4);
    client.getDesktopDatabase().prepare(`UPDATE media_items SET metadata_version = 'older'`).run();
    expect((await scan()).status).toBe("updated");
    expect(stars()).toBe(4);
  });

  it("stay when the photo was rated before its first scan", async () => {
    await rate(4);
    expect((await scan()).status).toBe("updated");
    expect(stars()).toBe(4);
  });

  it("stay when the user removed the rating that is in the file", async () => {
    editOutside(5);
    await scan();
    await rate(0);
    editOutside(5);
    await scan();
    expect(stars()).toBe(0);
    expect(listed()).toEqual([]);
  });

  it("stay, and are listed once, when another program changed the rating in the file", async () => {
    editOutside(2);
    await scan();
    await rate(4);
    editOutside(3);
    expect((await scan()).hasRatingConflict).toBe(true);
    expect(stars()).toBe(4);
    expect(listed()).toEqual([["file-changed", 4, 3]]);

    review.keepAppStarRatings("all");
    expect(listed()).toEqual([]);
    editOutside(3);
    expect((await scan()).hasRatingConflict).toBe(false);
    expect(listed()).toEqual([]);

    editOutside(1);
    await scan();
    expect(listed()).toEqual([["file-changed", 4, 1]]);
  });

  it("are replaced when the user takes the rating of the file, and follow the file from then on", async () => {
    editOutside(2);
    await scan();
    await rate(4);
    editOutside(3);
    await scan();
    review.takeFileStarRatings("all");
    expect(stars()).toBe(3);
    expect(listed()).toEqual([]);
    editOutside(5);
    await scan();
    expect(stars()).toBe(5);
  });

  it("leave the list when the user rates again or the file gets the same rating", async () => {
    editOutside(2);
    await scan();
    await rate(4);
    editOutside(3);
    await scan();
    await rate(5);
    expect(listed()).toEqual([]);
    editOutside(1);
    await scan();
    expect(listed()).toHaveLength(1);
    editOutside(5);
    await scan();
    expect(listed()).toEqual([]);
  });

  it("stay when the file cannot be read", async () => {
    await scan();
    await rate(4);
    editOutside(null);
    fileRating.isReadable = false;
    await scan();
    expect(stars()).toBe(4);
  });

  describe("when the file was missing for a while", () => {
    const putAnotherPhoto = (): void => {
      fs.copyFileSync(path.join(path.dirname(PHOTO), "20200821_101037.jpg"), photo);
    };
    beforeEach(async () => {
      await scan();
      await rate(4);
      fs.rmSync(photo);
      await scanMissing();
    });

    it("do not go to another photo with the same name", async () => {
      putAnotherPhoto();
      await scan();
      await scan();
      expect(stars()).toBeNull();
    });

    it("do not go to another photo when the entry is active again before the file is read", async () => {
      putAnotherPhoto();
      reconciliation.reconcileFolder(path.dirname(photo), new Set([photo]));
      await scan();
      expect(stars()).toBeNull();
    });

    it("stay when the user rates the new photo before it is read", async () => {
      putAnotherPhoto();
      reconciliation.reconcileFolder(path.dirname(photo), new Set([photo]));
      await rate(2);
      await scan();
      expect(stars()).toBe(2);
    });

    it("stay when the same photo comes back, and after later edits", async () => {
      fs.copyFileSync(PHOTO, photo);
      await scan();
      expect(stars()).toBe(4);
      fs.appendFileSync(photo, "edited");
      await scan();
      expect(stars()).toBe(4);
    });

    it("stay when the photo is found after another one took its name", async () => {
      putAnotherPhoto();
      await scan();
      const oldPath = photo;
      photo = path.join(root, "photos", "found.jpg");
      fs.copyFileSync(PHOTO, photo);
      await scan();
      expect(stars()).toBe(4);
      photo = oldPath;
      expect(stars()).toBeNull();
    });

    it("stay when the photo is found before the other one with its name is read", async () => {
      putAnotherPhoto();
      const oldPath = photo;
      photo = path.join(root, "photos", "found.jpg");
      fs.copyFileSync(PHOTO, photo);
      await scan();
      expect(stars()).toBe(4);
      photo = oldPath;
      await scan();
      expect(stars()).toBeNull();
    });

    it("stay when another rated photo is moved to the same name", async () => {
      const moved = photo;
      photo = path.join(root, "photos", "other.jpg");
      fs.copyFileSync(path.join(path.dirname(PHOTO), "20200821_101037.jpg"), photo);
      await scan();
      await rate(5);
      const other = photo;
      photo = moved;
      fs.renameSync(other, photo);
      await scan();
      expect(stars()).toBe(5);
    });

    it("stay when another scan had read the photo before it was removed", async () => {
      fs.copyFileSync(PHOTO, photo);
      await observe();
      const outdated = identity.getObservedFileStateByPaths([photo])[photo];
      putAnotherPhoto();
      await metadata.upsertMediaItemFromFilePath({ filePath: photo, observedState: outdated });
      await scan();
      expect(stars()).toBeNull();
      photo = path.join(root, "photos", "found.jpg");
      fs.copyFileSync(PHOTO, photo);
      await scan();
      expect(stars()).toBe(4);
    });

    it("stay when a scan that listed the photo earlier does not find it any more", async () => {
      await metadata.upsertMediaItemFromFilePath({ filePath: photo });
      putAnotherPhoto();
      await scan();
      expect(stars()).toBeNull();
      photo = path.join(root, "photos", "found.jpg");
      fs.copyFileSync(PHOTO, photo);
      await scan();
      expect(stars()).toBe(4);
    });

    it("stay when an older version removed the entry", async () => {
      client.getDesktopDatabase().prepare(`UPDATE media_items SET was_removed = 0`).run();
      putAnotherPhoto();
      await scan();
      expect(stars()).toBeNull();
    });

    it("stay when the user rates the new photo while it is read", async () => {
      putAnotherPhoto();
      reconciliation.reconcileFolder(path.dirname(photo), new Set([photo]));
      await observe();
      const reading = metadata.upsertMediaItemFromFilePath({ filePath: photo });
      await rate(2);
      await reading;
      expect(stars()).toBe(2);
    });

    it("stay when the photo is found in another folder", async () => {
      const id = client.getDesktopDatabase().prepare(`SELECT id FROM media_items`).get();
      fs.mkdirSync(path.join(root, "moved"));
      photo = path.join(root, "moved", "renamed.jpg");
      fs.copyFileSync(PHOTO, photo);
      await scan();
      expect(stars()).toBe(4);
      const rows = client.getDesktopDatabase().prepare(`SELECT id, deleted_at FROM media_items`).all();
      expect(rows).toEqual([{ ...(id as object), deleted_at: null }]);
    });
  });

  it("stay when the photo is found in a new folder before the old one is scanned", async () => {
    await scan();
    await rate(4);
    fs.mkdirSync(path.join(root, "moved"));
    const moved = path.join(root, "moved", "photo.jpg");
    fs.copyFileSync(photo, moved);
    fs.rmSync(photo);
    photo = moved;
    await scan();
    expect(stars()).toBe(4);
  });

  describe("when a moved photo was added without its content hash first", () => {
    beforeEach(async () => {
      await scan();
      await rate(4);
      const moved = path.join(root, "photos", "moved.jpg");
      fs.renameSync(photo, moved);
      photo = moved;
      // As an AI job does, or a scan that overlaps with another one.
      await metadata.upsertMediaItemFromFilePath({ filePath: photo });
      expect(stars()).toBeNull();
    });

    it("come back with the next scan", async () => {
      await scan();
      expect(stars()).toBe(4);
      const active = client.getDesktopDatabase().prepare(`SELECT 1 FROM media_items WHERE deleted_at IS NULL`).all();
      expect(active).toHaveLength(1);
    });

    it("do not replace a rating that the user gave the new entry in an older version", async () => {
      client
        .getDesktopDatabase()
        .prepare(`UPDATE media_items SET star_rating = 2, star_rating_origin = NULL WHERE source_path = ?`)
        .run(photo);
      await scan();
      expect(stars()).toBe(2);
    });

    it("come back when two scans had added it at the same time", async () => {
      const db = client.getDesktopDatabase();
      db.prepare(`DELETE FROM media_items WHERE source_path = ?`).run(photo);
      db.prepare(`DELETE FROM media_item_sources WHERE source_path = ?`).run(photo);
      const add = (): Promise<unknown> => metadata.upsertMediaItemFromFilePath({ filePath: photo });
      await Promise.all([add(), add()]);
      const orphans = `SELECT 1 FROM media_item_sources s WHERE NOT EXISTS (SELECT 1 FROM media_items m WHERE m.id = s.media_item_id)`;
      expect(db.prepare(orphans).all()).toHaveLength(0);
      await scan();
      expect(stars()).toBe(4);
    });

    it("come back when an older version left a source without an entry", async () => {
      const db = client.getDesktopDatabase();
      db.prepare(`UPDATE media_item_sources SET media_item_id = 'never-stored' WHERE source_path = ?`).run(photo);
      await scan();
      expect(stars()).toBe(4);
    });

    it("are not mixed up by another scan that had read a removed photo with this name", async () => {
      const outdated = { ...identity.getObservedFileStateByPaths([path.join(root, "photos", "photo.jpg")]) };
      const reading = Object.values(outdated)[0]!;
      await metadata.upsertMediaItemFromFilePath({
        filePath: photo,
        observedState: { ...reading, currentPath: photo, fileSize: 1, quickFingerprint: "1:1", strongHash: "other" },
      });
      await scan();
      expect(stars()).toBe(4);
    });

    it("do not replace a rating that the user gave the new entry", async () => {
      await rate(2);
      await scan();
      expect(stars()).toBe(2);
    });
  });

  it("stay with the original when a copy is found", async () => {
    await scan();
    await rate(4);
    const original = photo;
    photo = path.join(root, "photos", "copy.jpg");
    fs.copyFileSync(original, photo);
    await scan();
    expect(stars()).toBeNull();
    photo = original;
    expect(stars()).toBe(4);
  });

  it("a rating that was never made in the app follows the file", async () => {
    editOutside(2);
    await scan();
    editOutside(5);
    await scan();
    expect(stars()).toBe(5);
    expect(listed()).toEqual([]);
  });

  describe("from an older version", () => {
    it("stay when the file has no rating", async () => {
      await scan();
      await rate(4);
      forgetOrigin();
      editOutside(null);
      await scan();
      expect(stars()).toBe(4);
      expect(listed()).toEqual([]);
    });

    it("stay and are listed when the file has another one", async () => {
      await scan();
      await rate(4);
      forgetOrigin();
      editOutside(2);
      await scan();
      expect(stars()).toBe(4);
      expect(listed()).toEqual([["file-changed", 4, 2]]);
    });
  });

  it("are listed when they could not be written into the file, until it has them", async () => {
    await scan();
    await rate(4);
    review.markStarRatingWriteFailed(photo, 4);
    editOutside(null);
    await scan();
    expect(listed()).toEqual([["write-failed", 4, 0]]);
    editOutside(4);
    await scan();
    expect(listed()).toEqual([]);
  });

  it("are not listed for a write that a newer rating replaced", async () => {
    await scan();
    await rate(5);
    review.markStarRatingWriteFailed(photo, 4);
    expect(listed()).toEqual([]);
  });

  it("are not listed after a write that the reader of the app does not see", async () => {
    await scan();
    await rate(4);
    review.markStarRatingWriteFailed(photo, 4);
    editOutside(null);
    await metadata.upsertMediaItemFromFilePath({ filePath: photo, writtenStarRating: 4 });
    expect(listed()).toEqual([]);
    editOutside(null);
    await scan();
    expect(stars()).toBe(4);
    expect(listed()).toEqual([]);
  });

  it("are not listed when the file already has the rating that could not be written", async () => {
    await scan();
    await rate(0);
    review.markStarRatingWriteFailed(photo, 0);
    expect(listed()).toEqual([]);
  });

  it("can be decided for single photos", async () => {
    await scan();
    await rate(4);
    review.markStarRatingWriteFailed(photo, 4);
    const [item] = review.listStarRatingReviews().items;
    review.keepAppStarRatings(["another"]);
    expect(review.listStarRatingReviews().total).toBe(1);
    review.keepAppStarRatings([item!.mediaItemId]);
    expect(review.listStarRatingReviews()).toEqual({ items: [], total: 0 });
  });
});
