import { describe, expect, it, vi } from "vitest";

vi.mock("./client", () => ({ getDesktopDatabase: vi.fn() }));
vi.mock("./apply-catalog-path-moves", () => ({ applyCatalogPathMoves: vi.fn() }));

import { driveOf, isAnotherPhoto, type PhotoIdentity } from "./removed-photo";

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
