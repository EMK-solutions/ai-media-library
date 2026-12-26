/**
 * Windows file IDs are often larger than a JavaScript number can hold. Two files whose IDs become equal
 * when rounded must stay two files. Skipped when better-sqlite3 cannot load.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./keyword-search", () => ({ syncFtsForMediaItem: vi.fn() }));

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

/** Beyond 2^53, where only every second whole number exists: this and the next one are rounded to the same. */
const LARGE_ID = BigInt("9007199254740992");
const NEXT_ID = LARGE_ID + BigInt(1);
const NO_ID = BigInt(0);
/** What versions before the fix stored for `NEXT_ID`. */
const ROUNDED_ID = String(Number(NEXT_ID));
const PHOTO = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../test-assets/e2e-photos/face-detect-sample-01.jpg");

let client!: typeof import("./client");
let identity!: typeof import("./file-identity");
let metadata!: typeof import("./media-item-metadata");

describe.skipIf(!canOpenSqlite())("file identity with large file IDs", () => {
  let root = "";
  let folder = "";
  let first = "";
  let second = "";
  const ids = new Map<string, bigint>();
  let volume: bigint | undefined;

  beforeAll(async () => {
    client = await import("./client");
    identity = await import("./file-identity");
    metadata = await import("./media-item-metadata");
  });

  beforeEach(() => {
    client.__closeDesktopDatabaseForTesting();
    root = fs.mkdtempSync(path.join(os.tmpdir(), "emk-file-ids-"));
    folder = path.join(root, "photos");
    first = path.join(folder, "first.jpg");
    second = path.join(folder, "second.jpg");
    fs.mkdirSync(folder);
    fs.writeFileSync(first, "one");
    fs.writeFileSync(second, "two!");
    ids.clear();
    volume = undefined;
    ids.set(first, LARGE_ID).set(second, NEXT_ID);
    client.initDesktopDatabase(root);

    // Gives the ID as Node does: exact as a bigint, rounded as a number.
    const realStat = fsPromises.stat.bind(fsPromises);
    vi.spyOn(fsPromises, "stat").mockImplementation((async (target: string, options?: { bigint?: boolean }) => {
      const stats = await realStat(target, options as never);
      const id = ids.get(target);
      if (id !== undefined) Object.assign(stats, { ino: options?.bigint ? id : Number(id) });
      if (volume !== undefined) Object.assign(stats, { dev: options?.bigint ? volume : Number(volume) });
      return stats;
    }) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    client.__closeDesktopDatabaseForTesting();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const scan = async (files: string[]): Promise<string[]> => {
    const moves: string[] = [];
    await identity.observeFiles(files, folder, undefined, undefined, undefined, (from, to) =>
      moves.push(`${path.basename(from)} -> ${path.basename(to)}`),
    );
    return moves;
  };

  const readRows = (): Array<{ name: string; id: string | null }> =>
    (
      client
        .getDesktopDatabase()
        .prepare(`SELECT current_path, os_file_id FROM fs_objects WHERE deleted_at IS NULL ORDER BY current_path`)
        .all() as Array<{ current_path: string; os_file_id: string | null }>
    ).map((row) => ({ name: path.basename(row.current_path), id: row.os_file_id }));

  const setStoredId = (file: string, id: string): void => {
    client.getDesktopDatabase().prepare(`UPDATE fs_objects SET os_file_id = ? WHERE current_path = ?`).run(id, file);
  };

  /** Opens the database as an older version of the app left it. */
  const reopenAsUpdate = (): void => {
    client.getDesktopDatabase().prepare(`DELETE FROM schema_migrations WHERE id = '033_exact_file_ids'`).run();
    client.__closeDesktopDatabaseForTesting();
    client.initDesktopDatabase(root);
  };

  it("does not take the second file for the first one moved", async () => {
    expect(await scan([first, second])).toEqual([]);
    expect(await scan([first, second])).toEqual([]);
    expect(readRows()).toEqual([
      { name: "first.jpg", id: String(LARGE_ID) },
      { name: "second.jpg", id: String(NEXT_ID) },
    ]);
  });

  it("does not do it after a file was written either", async () => {
    await scan([first]);
    await identity.refreshObservedStateForPaths([second]);
    expect(readRows()).toHaveLength(2);
  });

  it("still follows a file that was moved", async () => {
    await scan([first]);
    const moved = path.join(folder, "moved.jpg");
    fs.renameSync(first, moved);
    ids.delete(first);
    ids.set(moved, LARGE_ID);
    expect(await scan([moved])).toEqual(["first.jpg -> moved.jpg"]);
  });

  it.each([0, -1])("does not match files on a drive that gives every file the ID %i", async (noId) => {
    ids.set(first, BigInt(noId)).set(second, BigInt(noId));
    expect(await scan([first, second])).toEqual([]);
    expect(readRows()).toEqual([
      { name: "first.jpg", id: null },
      { name: "second.jpg", id: null },
    ]);
  });

  it("does not take a rounded ID of an older version for the exact ID of another file", async () => {
    await scan([second]);
    // The rounded ID of the second file is the exact one of the first.
    setStoredId(second, ROUNDED_ID);
    reopenAsUpdate();
    expect(readRows()).toEqual([{ name: "second.jpg", id: `~${ROUNDED_ID}` }]);

    expect(await scan([first, second])).toEqual([]);
    expect(readRows()).toEqual([
      { name: "first.jpg", id: String(LARGE_ID) },
      { name: "second.jpg", id: String(NEXT_ID) },
    ]);
  });

  /** The second file, stored by an older version and then renamed after the update. */
  const renameAfterUpdate = async (newName = "renamed.jpg", size?: number): Promise<string> => {
    fs.copyFileSync(PHOTO, second);
    if (size) fs.truncateSync(second, size);
    await scan([second]);
    await metadata.upsertMediaItemFromFilePath({ filePath: second });
    setStoredId(second, ROUNDED_ID);
    client.getDesktopDatabase().prepare(`UPDATE media_items SET star_rating = 5`).run();
    if (volume !== undefined) {
      client.getDesktopDatabase().prepare(`UPDATE fs_objects SET volume_id = ?`).run(String(Number(volume)));
    }
    reopenAsUpdate();
    const renamed = path.join(folder, newName);
    fs.renameSync(second, renamed);
    ids.set(renamed, NEXT_ID);
    return renamed;
  };
  const readItems = (): unknown[] =>
    client.getDesktopDatabase().prepare(`SELECT filename, star_rating FROM media_items WHERE deleted_at IS NULL`).all();

  it("keeps the rating of a photo that is renamed after the update", async () => {
    const renamed = await renameAfterUpdate();
    expect(await scan([renamed])).toEqual(["second.jpg -> renamed.jpg"]);
    expect(readItems()).toEqual([{ filename: "renamed.jpg", star_rating: 5 }]);
    expect(readRows()).toEqual([{ name: "renamed.jpg", id: String(NEXT_ID) }]);
  });

  it("does not follow a rounded ID to a photo with other content", async () => {
    const renamed = await renameAfterUpdate();
    const { size, mtime } = fs.statSync(renamed);
    fs.writeFileSync(renamed, Buffer.alloc(size, 1));
    fs.utimesSync(renamed, mtime, mtime);
    // Only the content is different.
    const setFingerprint = `UPDATE fs_objects SET quick_fingerprint = ?`;
    const { mtimeMs } = fs.statSync(renamed);
    client.getDesktopDatabase().prepare(setFingerprint).run(`${size}:${Math.trunc(mtimeMs)}`);
    expect(await scan([renamed])).toEqual([]);
  });

  it("does not follow a rounded ID while the old file is still there", async () => {
    const renamed = await renameAfterUpdate();
    fs.copyFileSync(renamed, second);
    expect(await scan([renamed])).toEqual([]);
  });

  it("does not follow a rounded ID when the time is different and no hash is stored", async () => {
    const renamed = await renameAfterUpdate();
    client.getDesktopDatabase().prepare(`UPDATE fs_objects SET strong_hash = NULL`).run();
    fs.utimesSync(renamed, 1_600_000_000, 1_600_000_000);
    expect(await scan([renamed])).toEqual([]);
  });

  it("does not follow a rounded ID that fits two files", async () => {
    const renamed = await renameAfterUpdate();
    client
      .getDesktopDatabase()
      .prepare(
        `INSERT INTO fs_objects (id, library_id, current_path, volume_id, os_file_id, file_size, mtime_ms, ctime_ms,
           quick_fingerprint, strong_hash, last_seen_at, created_at, updated_at)
         SELECT 'copy', library_id, current_path || '.copy.jpg', volume_id, os_file_id, file_size, mtime_ms, ctime_ms,
           quick_fingerprint, strong_hash, last_seen_at, created_at, updated_at FROM fs_objects`,
      )
      .run();
    expect(await scan([renamed])).toEqual([]);
  });

  it("follows a file on a volume whose own ID was rounded", async () => {
    volume = NEXT_ID;
    expect(await scan([await renameAfterUpdate()])).toEqual(["second.jpg -> renamed.jpg"]);
  });

  describe("large files, which have no hash yet when the scan reads them", () => {
    const LARGE = 129 * 1024 * 1024;
    const storeHash = (file: string): void => {
      const hash = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
      client.getDesktopDatabase().prepare(`UPDATE fs_objects SET strong_hash = ?`).run(hash);
    };

    it("follows a rename that only changes upper and lower case", async () => {
      const renamed = await renameAfterUpdate("SECOND.jpg", LARGE);
      storeHash(renamed);
      expect(await scan([renamed])).toEqual(["second.jpg -> SECOND.jpg"]);
    });

    it("does not follow a rounded ID to other content", async () => {
      const renamed = await renameAfterUpdate(undefined, LARGE);
      client.getDesktopDatabase().prepare(`UPDATE fs_objects SET strong_hash = 'other'`).run();
      expect(await scan([renamed])).toEqual([]);
    });
  });

  it("marks IDs on a volume whose own ID was rounded", async () => {
    await scan([first]);
    setStoredId(first, "42");
    client.getDesktopDatabase().prepare(`UPDATE fs_objects SET volume_id = ?`).run(ROUNDED_ID);
    reopenAsUpdate();
    expect(readRows()).toEqual([{ name: "first.jpg", id: "~42" }]);
  });

  it("keeps the IDs that were never rounded", async () => {
    ids.set(first, LARGE_ID - BigInt(1)).set(second, NO_ID);
    await scan([first, second]);
    setStoredId(second, "0");
    reopenAsUpdate();
    expect(readRows()).toEqual([
      { name: "first.jpg", id: "9007199254740991" },
      { name: "second.jpg", id: null },
    ]);
  });
});
