import fs from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ candidates: [] as unknown[], move: vi.fn(), readFileStats: vi.fn() }));
vi.mock("../lib/file-stats", () => ({ readFileStats: mocks.readFileStats }));
vi.mock("./client", () => ({
  getDesktopDatabase: () => ({ prepare: () => ({ all: () => mocks.candidates, get: () => undefined }) }),
}));
vi.mock("./apply-catalog-path-moves", () => ({ applyCatalogPathMoves: mocks.move }));

import { driveOf, isAnotherPhoto, restoreMovedPhoto, type PhotoIdentity } from "./removed-photo";

const PHOTO: PhotoIdentity = {
  contentHash: "a",
  byteSize: 100,
  photoTakenAt: "2024-05-01T10:00:00",
  photoTakenPrecision: "instant",
};

describe("driveOf", () => {
  it.each([
    ["E:\\Photos\\a.jpg", "E:\\"],
    ["\\\\nas\\photos\\2024\\a.jpg", "\\\\nas\\photos\\"],
    ["/Volumes/Backup/Photos/a.jpg", "/Volumes/Backup"],
    ["/media/anna/USB/a.jpg", "/media/anna/USB"],
    ["/run/media/anna/USB/a.jpg", "/run/media/anna/USB"],
    ["/home/anna/a.jpg", "/"],
  ])("%s", (filePath, drive) => {
    expect(driveOf(filePath)).toBe(drive);
  });
});

describe("isAnotherPhoto", () => {
  it.each([
    ["the same file", {}, false],
    ["other content taken at another time", { contentHash: "b", photoTakenAt: "2024-05-01T10:00:09" }, true],
    ["other content without a capture time", { contentHash: "b", photoTakenAt: null, photoTakenPrecision: null }, true],
    ["other content with only the same day", { contentHash: "b", photoTakenPrecision: "day" }, true],
    ["an edited version with the same capture time", { contentHash: "b", byteSize: 90 }, false],
    ["a large file of the same size", { contentHash: null }, false],
    ["a large file of another size", { contentHash: null, byteSize: 90, photoTakenAt: null }, true],
    ["a file of unknown size and content", { contentHash: null, byteSize: null, photoTakenAt: null }, false],
  ] as const)("%s", (_case, found, expected) => {
    expect(isAnotherPhoto(PHOTO, { ...PHOTO, ...found })).toBe(expected);
  });
});

describe("restoreMovedPhoto", () => {
  const entry = (sourcePath: string, wasRemoved: 0 | 1, volumeId: string | null = null): unknown => ({
    sourcePath,
    filename: sourcePath.split("/").pop(),
    wasRemoved,
    volumeId,
  });
  /** What the disk answers: a size, or the code of the error. Other paths do not exist. */
  let disk: Record<string, number | string> = {};
  const restore = async (filePath = "/new/a.jpg"): Promise<string | null> => {
    await restoreMovedPhoto({ filePath, contentHash: "a", byteSize: 100, mtimeMs: 1, libraryId: "library" });
    return (mocks.move.mock.calls[0]?.[0] as Array<{ previousPath: string }> | undefined)?.[0]?.previousPath ?? null;
  };

  beforeEach(() => {
    mocks.move.mockReset().mockReturnValue(1);
    mocks.readFileStats.mockReset().mockResolvedValue({ volumeId: "7" });
    vi.spyOn(fs, "stat").mockImplementation((async (filePath: string) => {
      const answer = disk[filePath] ?? "ENOENT";
      if (typeof answer === "string") throw Object.assign(new Error(answer), { code: answer });
      return { size: answer };
    }) as unknown as typeof fs.stat);
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["finds a photo whose file is gone", 0, { "/mnt/usb": 0, "/mnt/usb/old": 0 }, true],
    ["leaves the entry of a photo that is still there", 0, { "/mnt/usb/old/a.jpg": 100 }, false],
    ["leaves it when access is denied", 0, { "/mnt/usb": 0, "/mnt/usb/old": 0, "/mnt/usb/old/a.jpg": "EPERM" }, false],
    ["leaves it when the file is busy", 1, { "/mnt/usb": 0, "/mnt/usb/old": 0, "/mnt/usb/old/a.jpg": "EBUSY" }, false],
    ["leaves it when only the empty folder of an unplugged drive is there", 0, { "/mnt/usb": 0 }, false],
    ["finds a removed photo whose folder is gone too", 1, { "/mnt/usb": 0 }, true],
    ["leaves a removed photo while its drive is unplugged", 1, {}, false],
    ["finds a removed photo when another one has its name", 1, { "/mnt/usb/old/a.jpg": 90 }, true],
  ] as const)("%s", async (_case, wasRemoved, answers, isFound) => {
    disk = answers;
    mocks.candidates = [entry("/mnt/usb/old/a.jpg", wasRemoved)];
    expect(await restore()).toBe(isFound ? "/mnt/usb/old/a.jpg" : null);
  });

  it("finds a photo whose whole library folder left a drive that is still connected", async () => {
    disk = { "/": 0 };
    mocks.candidates = [entry("/Photos/a.jpg", 0, "7")];
    expect(await restore()).toBe("/Photos/a.jpg");
  });

  it("does not take a photo from an unplugged drive when another one has its letter", async () => {
    vi.spyOn(process, "platform", "get").mockReturnValue("win32");
    disk = { "E:\\": 0, "E:\\Photos": 0 };
    mocks.candidates = [entry("E:\\Photos\\a.jpg", 0, "8")];
    expect(await restore()).toBeNull();
  });

  it("finds a photo in a folder that is a link to another drive", async () => {
    vi.spyOn(process, "platform", "get").mockReturnValue("win32");
    disk = { "C:\\": 0, "C:\\Photos": 0 };
    mocks.readFileStats.mockImplementation(async (folder: string) => ({ volumeId: folder === "C:\\" ? "7" : "8" }));
    mocks.candidates = [entry("C:\\Photos\\old\\a.jpg", 1, "8")];
    expect(await restore()).toBe("C:\\Photos\\old\\a.jpg");
  });

  it("prefers the entry with the most folders in common", async () => {
    disk = { "/": 0 };
    mocks.candidates = [entry("/old/one/a.jpg", 1), entry("/old/two/a.jpg", 1)];
    expect(await restore("/new/two/a.jpg")).toBe("/old/two/a.jpg");
  });
});
