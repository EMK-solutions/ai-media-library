import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasNetworkPaths, linkFolder, NETWORK_HOSTS, removeFolderWithLinks, toNetworkPath } from "./link-test-helpers";

vi.mock("../face-crop", () => ({ deleteFaceCropFiles: vi.fn(async () => undefined) }));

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

const PHOTO = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../test-assets/e2e-photos/face-detect-sample-01.jpg");

let client!: typeof import("../db/client");
let identity!: typeof import("../db/file-identity");
let items!: typeof import("../db/media-item-metadata");
let folders!: typeof import("../ipc/folder-utils");
let media!: typeof import("../fs-media");
let forgetting!: typeof import("./forget-folder");
let realPaths!: typeof import("../library-profiles/real-paths");
let root = "";

const at = (...names: string[]): string => path.join(root, ...names);

/** The same steps as a full folder scan: subfolders, file identities, items. */
async function scan(folder: string): Promise<void> {
  for (const subfolder of await folders.collectFoldersRecursively(folder)) {
    const files = (await media.listFolderMedia(subfolder)).map((file) => file.path);
    await identity.observeFiles(files, subfolder);
    for (const filePath of files) await items.upsertMediaItemFromFilePath({ filePath });
  }
}

const itemPaths = (): string[] =>
  (client.getDesktopDatabase().prepare(`SELECT source_path AS path FROM media_items ORDER BY 1`).all() as Array<{ path: string }>)
    .map((row) => path.relative(root, row.path).replaceAll("\\", "/"));

/** Counts and deletes, as the dialog does. */
async function remove(folderPath: string, keptFolders: string[]): Promise<{ counted: number; deleted: number }> {
  const deps = {
    readStoredRoots: async () => [folderPath, ...keptFolders],
    isRootsListProtected: () => false,
    findRealPath: (folder: string) => realPaths.findRealPath(folder, true),
    findFolderIds: (folder: string, paths: readonly string[]) => realPaths.findFolderIds(folder, paths, true),
    listRunningWork: () => [],
    stopRunningJobs: async () => true,
  };
  const request = { folderPath, keptFolders };
  const counted = await forgetting.countFolder(request, deps);
  const result = await forgetting.forgetFolder(request, { stopRunningWork: false }, deps, () => undefined);
  return { counted: counted.ok ? counted.itemCount : -1, deleted: result.ok ? result.itemCount : -1 };
}

describe.skipIf(!canOpenSqlite())("deleting the records of a folder that is reached through links", () => {
  beforeAll(async () => {
    client = await import("../db/client");
    identity = await import("../db/file-identity");
    items = await import("../db/media-item-metadata");
    folders = await import("../ipc/folder-utils");
    media = await import("../fs-media");
    forgetting = await import("./forget-folder");
    realPaths = await import("../library-profiles/real-paths");
  });

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    root = fs.mkdtempSync(path.join(os.tmpdir(), "emk-forget-links-"));
    fs.mkdirSync(at("db"));
    client.initDesktopDatabase(at("db"));
    for (const name of ["a.jpg", "keep/b.jpg"]) {
      fs.mkdirSync(path.dirname(at("photos", name)), { recursive: true });
      // Different bytes, so that the files are no duplicates.
      fs.writeFileSync(at("photos", name), Buffer.concat([fs.readFileSync(PHOTO), Buffer.from(name)]));
    }
  });

  afterEach(() => {
    client.__closeDesktopDatabaseForTesting();
    vi.restoreAllMocks();
    removeFolderWithLinks(root);
  });

  it("keeps the items of a kept folder that were scanned last through the removed link", async () => {
    linkFolder(at("photos"), at("link"));
    await scan(at("photos"));
    await scan(at("link"));
    // One item for each file, under the path scanned last.
    expect(itemPaths()).toEqual(["link/a.jpg", "link/keep/b.jpg"]);
    expect(await remove(at("link"), [at("photos")])).toEqual({ counted: 0, deleted: 0 });
    // The next scan of the kept folder takes them back.
    const ids = client.getDesktopDatabase().prepare(`SELECT id FROM media_items ORDER BY id`).all();
    await scan(at("photos"));
    expect(itemPaths()).toEqual(["photos/a.jpg", "photos/keep/b.jpg"]);
    expect(client.getDesktopDatabase().prepare(`SELECT id FROM media_items ORDER BY id`).all()).toEqual(ids);
  });

  it("keeps the items of a kept link that were scanned last through the removed folder", async () => {
    linkFolder(at("photos"), at("link"));
    await scan(at("link"));
    await scan(at("photos"));
    expect(itemPaths()).toEqual(["photos/a.jpg", "photos/keep/b.jpg"]);
    expect(await remove(at("photos"), [at("link")])).toEqual({ counted: 0, deleted: 0 });
    expect(itemPaths()).toHaveLength(2);
  });

  it("keeps only the shared part when the removed link leads to a parent of the kept folder", async () => {
    linkFolder(at("photos"), at("link"));
    await scan(at("photos", "keep"));
    await scan(at("link"));
    expect(await remove(at("link"), [at("photos", "keep")])).toEqual({ counted: 1, deleted: 1 });
    expect(itemPaths()).toEqual(["link/keep/b.jpg"]);
  });

  it("keeps only the shared part when a kept link leads into the removed folder", async () => {
    linkFolder(at("photos", "keep"), at("link"));
    await scan(at("link"));
    await scan(at("photos"));
    expect(await remove(at("photos"), [at("link")])).toEqual({ counted: 1, deleted: 1 });
    expect(itemPaths()).toEqual(["photos/keep/b.jpg"]);
  });

  describe.skipIf(!hasNetworkPaths())("a network folder with two names", () => {
    const [one, two] = NETWORK_HOSTS;
    const itemNames = (): string[] =>
      (client.getDesktopDatabase().prepare(`SELECT source_path AS path FROM media_items ORDER BY 1`).all() as Array<{ path: string }>)
        .map((row) => row.path);

    it.each([
      ["the first name", one, two],
      ["the second name", two, one],
    ])("keeps the items when %s is removed", async (_name, removedHost, keptHost) => {
      const removed = toNetworkPath(removedHost, at("photos"));
      const kept = toNetworkPath(keptHost, at("photos"));
      expect(await realPaths.findRealPath(removed, true)).not.toBe(await realPaths.findRealPath(kept, true));
      await scan(kept);
      await scan(removed);
      expect(itemNames()).toEqual([path.join(removed, "a.jpg"), path.join(removed, "keep", "b.jpg")]);
      expect(await remove(removed, [kept])).toEqual({ counted: 0, deleted: 0 });
      expect(itemNames()).toHaveLength(2);
    });

    it("keeps the items when the folder is kept or removed by its drive letter", async () => {
      const network = toNetworkPath(one, at("photos"));
      await scan(at("photos"));
      await scan(network);
      expect(await remove(network, [at("photos")])).toEqual({ counted: 0, deleted: 0 });
      await scan(at("photos"));
      expect(await remove(at("photos"), [network])).toEqual({ counted: 0, deleted: 0 });
      expect(itemNames()).toHaveLength(2);
    });

    it("keeps only the shared part when a folder in the removed one is kept", async () => {
      const removed = toNetworkPath(one, at("photos"));
      const kept = toNetworkPath(two, at("photos", "keep"));
      await scan(kept);
      await scan(removed);
      expect(await remove(removed, [kept])).toEqual({ counted: 1, deleted: 1 });
      expect(itemNames()).toEqual([path.join(removed, "keep", "b.jpg")]);
    });

    it("keeps the items when a folder above the removed one is kept", async () => {
      const removed = toNetworkPath(one, at("photos", "keep"));
      const kept = toNetworkPath(two, at("photos"));
      await scan(kept);
      await scan(removed);
      expect(itemNames()).toContain(path.join(removed, "b.jpg"));
      expect(await remove(removed, [kept])).toEqual({ counted: 0, deleted: 0 });
      expect(itemNames()).toHaveLength(2);
    });

    it("deletes everything when another folder of the share is kept", async () => {
      fs.mkdirSync(at("other"));
      const removed = toNetworkPath(one, at("photos"));
      await scan(removed);
      expect(await remove(removed, [toNetworkPath(two, at("other")), at("other")])).toEqual({ counted: 2, deleted: 2 });
      expect(itemNames()).toEqual([]);
    });
  });

  it("deletes everything of an ordinary folder next to a kept one", async () => {
    fs.mkdirSync(at("other"));
    fs.copyFileSync(PHOTO, at("other", "c.jpg"));
    await scan(at("photos"));
    await scan(at("other"));
    expect(await remove(at("photos"), [at("other")])).toEqual({ counted: 2, deleted: 2 });
    expect(itemPaths()).toEqual(["other/c.jpg"]);
  });

  it("does not scan through a link inside a folder", async () => {
    fs.mkdirSync(at("removed"));
    linkFolder(at("photos"), at("removed", "inner"));
    await scan(at("removed"));
    expect(itemPaths()).toEqual([]);
  });
});
