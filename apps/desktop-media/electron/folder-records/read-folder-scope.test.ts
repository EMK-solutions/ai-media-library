import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findFolderIds, findRealPath } from "../library-profiles/real-paths";
import { linkFolder, removeFolderWithLinks } from "./link-test-helpers";
import { readFolderScope, type FolderScopeDeps } from "./read-folder-scope";

const realPathOf = vi.fn<FolderScopeDeps["findRealPath"]>();
const folderIdsOf = vi.fn<FolderScopeDeps["findFolderIds"]>();

async function readContains(folderPath: string, keptFolders: string[]): Promise<(target: string) => boolean> {
  const scope = await readFolderScope(
    { folderPath, keptFolders },
    {
      readStoredRoots: async () => [folderPath, ...keptFolders],
      isRootsListProtected: () => false,
      findRealPath: realPathOf,
      findFolderIds: folderIdsOf,
    },
  );
  return (target) => scope!.contains(target);
}

beforeEach(() => {
  realPathOf.mockReset();
  folderIdsOf.mockReset().mockImplementation(async (_folder, paths) => paths.map(() => null));
});

describe("readFolderScope with real links", () => {
  let root = "";
  const at = (...names: string[]): string => path.join(root, ...names);

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "emk-scope-links-"));
    fs.mkdirSync(at("photos", "keep"), { recursive: true });
    realPathOf.mockImplementation((folder) => findRealPath(folder, true));
    folderIdsOf.mockImplementation((folder, paths) => findFolderIds(folder, paths, true));
  });
  afterEach(() => removeFolderWithLinks(root));

  it("protects everything behind a removed link to a kept folder, or into one", async () => {
    linkFolder(at("photos"), at("link"));
    linkFolder(at("photos", "keep"), at("deep-link"));
    expect((await readContains(at("link"), [at("photos")]))(at("link", "a.jpg"))).toBe(false);
    expect((await readContains(at("deep-link"), [at("photos")]))(at("deep-link", "a.jpg"))).toBe(false);
  });

  it("protects only the kept part behind a removed link to a parent", async () => {
    linkFolder(at("photos"), at("link"));
    const contains = await readContains(at("link"), [at("photos", "keep")]);
    expect(contains(at("link", "keep", "a.jpg"))).toBe(false);
    expect(contains(at("link", "a.jpg"))).toBe(true);
  });

  it("protects what a kept link into the removed folder reaches", async () => {
    linkFolder(at("photos", "keep"), at("link"));
    const contains = await readContains(at("photos"), [at("link")]);
    expect(contains(at("photos", "keep", "a.jpg"))).toBe(false);
    expect(contains(at("photos", "a.jpg"))).toBe(true);
  });

  it("protects everything when a kept link leads to a parent, or two links to one folder", async () => {
    linkFolder(root, at("photos", "keep", "up"));
    linkFolder(at("photos"), at("one"));
    linkFolder(at("photos"), at("two"));
    expect((await readContains(at("photos"), [at("photos", "keep", "up")]))(at("photos", "a.jpg"))).toBe(false);
    expect((await readContains(at("one"), [at("two")]))(at("one", "a.jpg"))).toBe(false);
  });

  it("deletes with a link to somewhere else", async () => {
    fs.mkdirSync(at("other"));
    linkFolder(at("photos"), at("link"));
    expect((await readContains(at("link"), [at("other")]))(at("link", "a.jpg"))).toBe(true);
  });
});

describe("readFolderScope", () => {
  it("asks for no real path when no folder stays, or when the text already protects all", async () => {
    expect((await readContains("D:\\Photos", []))("D:\\Photos\\a.jpg")).toBe(true);
    expect((await readContains("D:\\Photos", ["D:\\"]))("D:\\Photos\\a.jpg")).toBe(false);
    expect(realPathOf).not.toHaveBeenCalled();
    expect(folderIdsOf).not.toHaveBeenCalled();
  });

  it("asks for all folders at the same time, the removed one first", async () => {
    let answer: (realPath: null) => void = () => undefined;
    const pending = new Promise<null>((resolve) => (answer = resolve));
    realPathOf.mockReturnValue(pending);
    const reading = readContains("D:\\Photos", ["E:\\A", "E:\\B"]);
    await vi.waitFor(() => expect(realPathOf).toHaveBeenCalledTimes(3));
    expect(realPathOf.mock.calls.map(([folder]) => folder)).toEqual(["D:\\Photos", "E:\\A", "E:\\B"]);
    answer(null);
    await reading;
  });

  it("compares the text of a kept folder that is off, and deletes the others", async () => {
    realPathOf.mockImplementation(async (folder) => (folder.startsWith("Z:") ? null : folder));
    const contains = await readContains("D:\\Reachable", ["Z:\\Off", "D:\\Reachable\\Keep"]);
    expect(contains("D:\\Reachable\\a.jpg")).toBe(true);
    expect(contains("D:\\Reachable\\Keep\\a.jpg")).toBe(false);
  });

  it("still uses the last real path when the drive does not answer any more", async () => {
    realPathOf.mockImplementation(async (folder) => (folder === "D:\\Was link" ? "E:\\Real" : folder));
    expect((await readContains("D:\\Was link", ["E:\\Real"]))("D:\\Was link\\a.jpg")).toBe(false);
    realPathOf.mockResolvedValue(null);
    expect((await readContains("D:\\Was link", ["E:\\Real"]))("D:\\Was link\\a.jpg")).toBe(false);
  });
});

/** A fake server with two names, so that these tests run on every system. */
describe("readFolderScope for a network folder with two names", () => {
  const NAS = "\\\\NAS\\photos";
  const BY_IP = "\\\\192.168.0.9\\photos";
  /** `Z:` is a mapped drive to the address. */
  const toRealPath = (folder: string): string => folder.replace(/^Z:/, BY_IP);
  /** The same for both names. The drive root and each share have one too. */
  const toId = (folder: string): string => folder.replace(BY_IP, NAS).replace(/\\$/, "").toLowerCase();

  beforeEach(() => {
    realPathOf.mockImplementation(async (folder) => toRealPath(folder));
    folderIdsOf.mockImplementation(async (_folder, paths) => paths.map(toId));
  });

  it.each([
    [NAS, "Z:\\"],
    ["Z:\\", NAS],
    [NAS, BY_IP],
    [`${NAS}\\2020`, "Z:\\2020"],
    // A folder above the removed one.
    [`${NAS}\\2020\\May`, "Z:\\"],
    ["Z:\\2020\\May", `${NAS}\\2020`],
  ])("deletes nothing of %s when %s stays", async (removed, kept) => {
    const contains = await readContains(removed, [kept]);
    expect(contains(removed)).toBe(false);
    expect(contains(`${removed}\\a.jpg`)).toBe(false);
  });

  it.each([
    [NAS, "Z:\\2020\\May", "2020\\May"],
    ["Z:\\", `${NAS}\\2020`, "2020"],
    [`${NAS}\\2020`, "Z:\\2020\\May", "May"],
  ])("deletes %s without the part that %s leads to", async (removed, kept, part) => {
    const contains = await readContains(removed, [kept]);
    expect(contains(`${removed}\\${part}\\a.jpg`)).toBe(false);
    expect(contains(`${removed}\\${part.toUpperCase()}\\a.jpg`)).toBe(false);
    expect(contains(`${removed}\\${part} 2\\a.jpg`)).toBe(true);
    expect(contains(`${removed}\\a.jpg`)).toBe(true);
  });

  it("deletes everything next to other folders on the same drive or share", async () => {
    const contains = await readContains(`${NAS}\\2020`, ["Z:\\2021", `${NAS}\\2020 b`, "D:\\Photos"]);
    expect(contains(`${NAS}\\2020\\a.jpg`)).toBe(true);
    expect((await readContains("D:\\Photos", ["D:\\Other", NAS]))("D:\\Photos\\a.jpg")).toBe(true);
  });

  it("treats unknown identities as different", async () => {
    folderIdsOf.mockImplementation(async (_folder, paths) => paths.map(() => null));
    expect((await readContains("\\\\A\\x\\new", ["\\\\B\\x\\new"]))("\\\\A\\x\\new\\a.jpg")).toBe(true);
  });

  it("reads the identities from the path as given when there is no real path", async () => {
    realPathOf.mockResolvedValue(null);
    expect((await readContains(`${NAS}\\ram`, [`${BY_IP}\\ram`]))(`${NAS}\\ram\\a.jpg`)).toBe(false);
  });

  it("still uses the last identities when the server does not answer any more", async () => {
    const isKept = async (): Promise<boolean> => !(await readContains(`${NAS}\\last`, ["Z:\\last"]))(`${NAS}\\last\\a.jpg`);
    expect(await isKept()).toBe(true);
    realPathOf.mockResolvedValue(null);
    folderIdsOf.mockImplementation(async (_folder, paths) => paths.map(() => null));
    expect(await isKept()).toBe(true);
  });
});

describe("readFolderScope with a drive that hangs", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    realPathOf.mockImplementation((folder) => findRealPath(folder, true));
    folderIdsOf.mockImplementation((folder, paths) => findFolderIds(folder, paths, true));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Answers after `delayMs`, and fails after 30 seconds, as a server that is off. */
  const answerLate = <T>(value: T, delayMs: number): Promise<T> =>
    new Promise((resolve, reject) => {
      if (delayMs < 30_000) setTimeout(() => resolve(value), delayMs);
      else setTimeout(() => reject(new Error("ETIMEDOUT")), 30_000);
    });

  async function measure(
    realPathMs: (folder: string) => number,
    idMs: (folder: string) => number,
    keptFolders = ["/off/1", "/on/22"],
  ): Promise<number> {
    vi.spyOn(fsPromises, "realpath").mockImplementation(((folder: string) => answerLate(folder, realPathMs(folder))) as never);
    vi.spyOn(fsPromises, "stat").mockImplementation(((folder: string) => answerLate({ dev: BigInt(1), ino: BigInt(folder.length) }, idMs(folder))) as never);
    const startedAt = performance.now();
    let endedAt = 0;
    const reading = readContains("/slow/a", keptFolders).then(() => (endedAt = performance.now()));
    await vi.advanceTimersByTimeAsync(70_000);
    await reading;
    return endedAt - startedAt;
  }

  it("waits 2 seconds for one drive that is off", async () => {
    const isOff = (folder: string): number => (folder.startsWith("/off") ? 30_000 : 1);
    expect(await measure(isOff, isOff)).toBe(2000);
    // The other folders were still identified.
    expect(vi.mocked(fsPromises.stat).mock.calls.map(([folder]) => folder)).toEqual(["/slow/a", "/slow", "/", "/on/22", "/on"]);
  });

  it("asks a drive that is off only once, also when it had to wait for a slot", async () => {
    const isOff = (folder: string): number => (folder.startsWith("/off") ? 30_000 : 20);
    expect(await measure(isOff, isOff, ["/on/22", "/off/1"])).toBeLessThan(2100);
    expect(vi.mocked(fsPromises.stat).mock.calls.map(([folder]) => folder)).not.toContain("/off/1");
  });

  it("never waits longer than 4 seconds", async () => {
    expect(await measure(() => 990, () => 30_000)).toBeLessThanOrEqual(4000);
    expect(await measure(() => 1_999, () => 30_000)).toBeLessThanOrEqual(4000);
    expect(await measure(() => 30_000, () => 30_000)).toBe(2000);
  });
});
