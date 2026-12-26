import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetActiveLibraryForTesting, resolveActiveLibrary } from "./active-library";
import { createInitialRegistry, serializeLibraryRegistry } from "./registry-format";
import {
  compareFolders,
  describeRootOverlap,
  dropForeignRoots,
  findRootOverlap,
  type FolderRelation,
} from "./root-overlap";

const NOW = "2026-12-25T10:00:00.000Z";

describe("compareFolders", () => {
  it.each<[string, string, FolderRelation | null]>([
    ["D:\\Doc", "D:\\Doc", "same"],
    ["D:\\Doc\\Tax", "D:\\Doc", "inside"],
    ["D:\\Doc", "D:\\Doc\\Tax\\2026", "contains"],
    ["D:\\Doc", "D:\\Docs", null],
    ["D:\\Docs", "D:\\Doc", null],
    ["d:\\DOC\\tax", "D:\\Doc", "inside"],
    ["/photos/A", "/photos/a", null],
    ["/photos/a", "/photos/a", "same"],
    ["/photos/a/b", "/photos/a", "inside"],
    ["/photos/a", "/photos/ab", null],
    ["D:\\", "D:\\Photos", "contains"],
    ["D:\\Photos", "D:\\", "inside"],
    ["D:\\", "d:/", "same"],
    ["/", "/photos", "contains"],
    ["/photos", "/", "inside"],
    ["\\\\server\\share", "\\\\SERVER\\share\\photos", "contains"],
    ["\\\\server\\share\\photos", "\\\\server\\share", "inside"],
    ["\\\\server\\share", "\\\\server\\share2", null],
    ["D:/Doc/Tax", "D:\\Doc", "inside"],
    ["D:\\Doc\\", "D:\\Doc", "same"],
    ["/photos/a/", "/photos/a", "same"],
    ["C:\\Doc", "D:\\Doc", null],
    ["C:\\", "D:\\", null],
  ])("%s to %s: %s", (folder, other, relation) => {
    expect(compareFolders(folder, other)).toBe(relation);
  });
});

describe("describeRootOverlap", () => {
  it.each<[FolderRelation, string]>([
    ["same", 'This folder is already in the library "Trips".'],
    ["inside", 'This folder is inside D:\\Trips, which belongs to the library "Trips".'],
    ["contains", 'This folder contains D:\\Trips, which belongs to the library "Trips".'],
  ])("%s", (relation, message) => {
    expect(describeRootOverlap({ libraryName: "Trips", libraryFolder: "D:\\Trips", relation })).toBe(message);
  });
});

describe("folders of other libraries", () => {
  let tempDir: string;
  let userDataPath: string;
  let sharedFile: string;
  let ownFile: string;
  let folder: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-root-overlap-test-"));
    userDataPath = path.join(tempDir, "data");
    sharedFile = path.join(userDataPath, "media-settings.json");
    ownFile = path.join(userDataPath, "libraries", "second", "library-settings.json");
    folder = path.join(tempDir, "photos");
    fs.mkdirSync(path.dirname(ownFile), { recursive: true });
    fs.mkdirSync(path.join(folder, "2026"), { recursive: true });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    __resetActiveLibraryForTesting();
    vi.restoreAllMocks();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  function openLibrary(id: "default" | "second", removedAt: string | null = null): void {
    const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: true });
    const second = {
      id: "second",
      name: "Documents",
      dataDir: "libraries/second",
      createdAt: NOW,
      initializedAt: NOW,
      removedAt,
    };
    const registry = { ...initial, activeLibraryId: id, libraries: [...initial.libraries, second] };
    fs.writeFileSync(path.join(userDataPath, "libraries.json"), serializeLibraryRegistry(registry));
    resolveActiveLibrary(userDataPath);
  }

  function saveSharedRoots(roots: unknown[]): void {
    fs.writeFileSync(sharedFile, JSON.stringify({ libraryRoots: roots }));
  }

  function saveOwnRoots(roots: string[], version = 1): void {
    fs.writeFileSync(ownFile, JSON.stringify({ version, libraryRoots: roots }));
  }

  it("finds nothing without a list of libraries", async () => {
    saveSharedRoots([folder]);
    resolveActiveLibrary(userDataPath);

    expect(await findRootOverlap(userDataPath, folder)).toBeNull();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("finds a folder of another library while the default one is open", async () => {
    openLibrary("default");
    saveOwnRoots([folder]);
    const expected = { libraryName: "Documents", libraryFolder: folder };

    expect(await findRootOverlap(userDataPath, folder)).toEqual({ ...expected, relation: "same" });
    expect(await findRootOverlap(userDataPath, path.join(folder, "2026"))).toEqual({
      ...expected,
      relation: "inside",
    });
    expect(await findRootOverlap(userDataPath, tempDir)).toEqual({ ...expected, relation: "contains" });
    expect(await findRootOverlap(userDataPath, `${folder}2`)).toBeNull();
  });

  it("finds a folder of the default library while another one is open", async () => {
    openLibrary("second");
    saveSharedRoots([5, folder]);

    expect(await findRootOverlap(userDataPath, folder)).toEqual({
      libraryName: "My library",
      libraryFolder: folder,
      relation: "same",
    });
  });

  it("ignores the open library and removed ones", async () => {
    openLibrary("default", NOW);
    saveSharedRoots([folder]);
    saveOwnRoots([folder]);

    expect(await findRootOverlap(userDataPath, folder)).toBeNull();
  });

  it("follows a link on either side", async () => {
    openLibrary("default");
    const link = path.join(tempDir, "link");
    fs.symlinkSync(folder, link, "junction");

    saveOwnRoots([folder]);
    expect(await findRootOverlap(userDataPath, path.join(link, "2026"))).toMatchObject({ relation: "inside" });
    saveOwnRoots([link]);
    expect(await findRootOverlap(userDataPath, folder)).toMatchObject({
      libraryFolder: link,
      relation: "same",
    });
  });

  it("compares a folder that does not exist by its spelling", async () => {
    openLibrary("default");
    const missing = path.join(tempDir, "missing");
    saveOwnRoots([missing]);

    expect(await findRootOverlap(userDataPath, path.join(missing, "a"))).toMatchObject({ relation: "inside" });
    expect(await findRootOverlap(userDataPath, folder)).toBeNull();
  });

  it.each<[string, () => void]>([
    ["missing", () => undefined],
    ["damaged", () => fs.writeFileSync(ownFile, "{ damaged")],
    ["newer", () => saveOwnRoots([folder], 2)],
    ["unreadable", () => fs.mkdirSync(ownFile)],
  ])("does not block, but warns, when the folder list of another library is %s", async (_problem, prepare) => {
    openLibrary("default");
    prepare();

    expect(await findRootOverlap(userDataPath, folder)).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("Documents"), expect.anything());
  });

  it("does not warn for a library that was never opened", async () => {
    openLibrary("default");
    const listFile = path.join(userDataPath, "libraries.json");
    const list = JSON.parse(fs.readFileSync(listFile, "utf-8")) as { libraries: Array<Record<string, unknown>> };
    list.libraries[1]!.initializedAt = null;
    fs.writeFileSync(listFile, JSON.stringify(list));

    expect(await findRootOverlap(userDataPath, folder)).toBeNull();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each<[string, () => void]>([
    ["damaged", () => fs.writeFileSync(sharedFile, "{ damaged")],
    ["unreadable", () => fs.mkdirSync(sharedFile)],
  ])("does not block, but warns, when the shared settings are %s", async (_problem, prepare) => {
    openLibrary("second");
    prepare();

    expect(await findRootOverlap(userDataPath, folder)).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("My library"), expect.anything());
  });

  it("does not block, but warns, when the list of libraries is damaged", async () => {
    openLibrary("default");
    saveOwnRoots([folder]);
    fs.writeFileSync(path.join(userDataPath, "libraries.json"), "{ damaged");

    expect(await findRootOverlap(userDataPath, folder)).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it("looks up no real path when the spelling is enough", async () => {
    openLibrary("default");
    saveOwnRoots([folder, path.join(tempDir, "other")]);
    const realpath = vi.spyOn(fsPromises, "realpath");

    expect(await findRootOverlap(userDataPath, path.join(folder, "2026"))).toMatchObject({ relation: "inside" });
    expect(await dropForeignRoots(userDataPath, [], [folder])).toEqual([]);

    expect(realpath).not.toHaveBeenCalled();
  });

  it("has at most two open calls for folders that never answer, and waits for them only once", async () => {
    openLibrary("default");
    saveOwnRoots([1, 2, 3, 4, 5].map((server) => `\\\\192.0.2.${server}\\share`));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const giveUp: Array<() => void> = [];
    let openCalls = 0;
    let mostOpenCalls = 0;
    const realpath = (called: string): Promise<string> => {
      openCalls += 1;
      mostOpenCalls = Math.max(mostOpenCalls, openCalls);
      const answer = called.includes("192.0.2.")
        ? new Promise<string>((_resolve, reject) => giveUp.push(() => reject(new Error("ENOENT"))))
        : Promise.resolve(called);
      return answer.finally(() => {
        openCalls -= 1;
      });
    };
    const spy = vi.spyOn(fsPromises, "realpath").mockImplementation(realpath as typeof fsPromises.realpath);

    const search = findRootOverlap(userDataPath, folder);
    await vi.waitFor(() => expect(giveUp).toHaveLength(2));
    expect(spy.mock.calls[0]).toEqual([folder]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await search).toBeNull();

    // The time stands still now, so the save would never end if it waited again.
    expect(await dropForeignRoots(userDataPath, [], [folder])).toEqual([folder]);
    expect(mostOpenCalls).toBe(2);
    expect(giveUp).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
    giveUp.forEach((answer) => answer());
    await vi.advanceTimersByTimeAsync(0);
    expect(openCalls).toBe(0);
  });

  it("drops only new folders of other libraries and keeps the order", async () => {
    openLibrary("default");
    const stored = path.join(folder, "2026");
    const own = path.join(tempDir, "own");
    saveOwnRoots([folder]);

    const kept = await dropForeignRoots(userDataPath, [`${stored}${path.sep}`], [folder, stored, own]);

    expect(kept).toEqual([stored, own]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(folder));
  });

  it("keeps all folders when the comparison fails", async () => {
    openLibrary("default");
    const roots = [folder, null as unknown as string];

    expect(await dropForeignRoots(userDataPath, [], roots)).toBe(roots);
  });
});
