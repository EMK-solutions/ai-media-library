import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findRealPath } from "../library-profiles/real-paths";
import { linkFolder, removeFolderWithLinks } from "./link-test-helpers";
import { readFolderScope, type FolderScopeDeps } from "./read-folder-scope";

const realPathOf = vi.fn<FolderScopeDeps["findRealPath"]>();

async function readContains(folderPath: string, keptFolders: string[]): Promise<(target: string) => boolean> {
  const scope = await readFolderScope(
    { folderPath, keptFolders },
    { readStoredRoots: async () => [folderPath, ...keptFolders], isRootsListProtected: () => false, findRealPath: realPathOf },
  );
  return (target) => scope!.contains(target);
}

beforeEach(() => {
  realPathOf.mockReset();
});

describe("readFolderScope with real links", () => {
  let root = "";
  const at = (...names: string[]): string => path.join(root, ...names);

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "emk-scope-links-"));
    fs.mkdirSync(at("photos", "keep"), { recursive: true });
    realPathOf.mockImplementation((folder) => findRealPath(folder, true));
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
