import { describe, expect, it } from "vitest";
import { contentKey, isVersionOf, planNameChanges, type CatalogPhoto, type FileOnDisk } from "./plan-name-changes";

const photo = (sourcePath: string, contentHash: string | null, more: Partial<CatalogPhoto> = {}): CatalogPhoto => ({
  id: sourcePath,
  sourcePath,
  contentHash,
  byteSize: 10,
  mtimeMs: 1,
  photoTakenAt: "2024-05-01T10:00:00",
  photoTakenPrecision: "instant",
  starRating: null,
  width: 4000,
  height: 3000,
  isRemoved: 0,
  ...more,
});
const file = (path: string, contentHash: string | null): FileOnDisk => ({ path, contentHash, byteSize: 10, mtimeMs: 1 });
const plan = (catalog: CatalogPhoto[], files: FileOnDisk[], others: string[] = []): string[] =>
  planNameChanges({ catalog, files, diskPaths: new Set([...files.map((f) => f.path), ...others]) }).changes.map(
    (change) => `${change.photo.sourcePath} > ${change.newPath}`,
  );

describe("planNameChanges", () => {
  it.each([
    ["nothing changed", ["1:a", "2:b"], ["1:a", "2:b"], []],
    ["swapped", ["1:a", "2:b"], ["1:b", "2:a"], ["2 > 1", "1 > 2"]],
    ["renumbered", ["1:a", "2:b", "3:c"], ["1:b", "2:c"], ["2 > 1", "3 > 2"]],
    ["moved up", ["1:a", "2:b"], ["1:n", "2:a", "3:b"], ["1 > 2", "2 > 3"]],
    ["edited", ["1:a", "2:b"], ["1:n", "2:b"], []],
    ["replaced by a copy", ["1:a", "2:b"], ["1:b", "2:b"], []],
    ["only moved to a free name, which is planned elsewhere", ["1:a"], ["2:a"], []],
  ])("%s", (_case, catalog, files, expected) => {
    const split = (entry: string): [string, string] => entry.split(":") as [string, string];
    expect(plan(catalog.map((entry) => photo(...split(entry))), files.map((entry) => file(...split(entry))))).toEqual(expected);
  });

  it("does not move a photo that is still on the disk but was not read", () => {
    expect(plan([photo("1", "a"), photo("2", "b")], [file("1", "b")], ["2"])).toEqual([]);
  });

  it("leaves an entry alone when its content is not known", () => {
    expect(plan([photo("1", null), photo("2", "b")], [file("1", "b")])).toEqual([]);
  });
});

describe("contentKey", () => {
  it("uses size and time for a large file, whose stored hash can be out of date", () => {
    const byteSize = 200 * 1024 * 1024;
    expect(contentKey({ contentHash: "old", byteSize, mtimeMs: 5.7 })).toBe(`${byteSize}:5`);
    expect(contentKey({ contentHash: "a", byteSize: 10, mtimeMs: 5 })).toBe("a");
  });
});

describe("isVersionOf", () => {
  const otherTime = { photoTakenAt: "2024-05-01T11:00:00" };
  const noTime = { photoTakenAt: null, photoTakenPrecision: null };
  it.each([
    ["C:\\p\\a.jpg", "C:\\p\\a-edited.jpg", {}, true],
    ["/p/a.jpg", "/edits/a.jpg", {}, true],
    ["/p/a.jpg", "/p/old_a.jpg", {}, true],
    ["/p/a.jpg", "/p/backup.jpg", {}, true],
    ["/p/IMG_1.jpg", "/p/IMG_E1.jpg", {}, true],
    ["/p/002.jpg", "/p/003.jpg", {}, false],
    ["/p/IMG_1.jpg", "/p/IMG_12.jpg", {}, false],
    ["/p/a.jpg", "/p/a (1).jpg", { ...otherTime, byteSize: 90_000 }, false],
    ["/p/a.jpg", "/p/a (1).jpg", { ...otherTime, byteSize: 44_000 }, true],
    ["/p/a.jpg", "/p/a (1).jpg", { ...otherTime, width: 3000 }, false],
    ["/p/a.jpg", "/p/backup.jpg", otherTime, true],
    ["/p/1.jpg", "/p/2.jpg", otherTime, false],
    ["/p/a.png", "/p/a (1).png", noTime, true],
    ["/p/2.png", "/p/3.png", noTime, false],
  ])("%s, %s", (first, second, more, expected) => {
    expect(isVersionOf(photo(first, "a", more === noTime ? noTime : {}), photo(second, "b", more), false)).toBe(expected);
  });

  it("uses the given answer when neither the time nor the names tell", () => {
    expect(isVersionOf(photo("/p/a.png", "a", noTime), photo("/p/b.png", "b", noTime), true)).toBe(true);
    expect(isVersionOf(photo("/p/a.png", "a", noTime), photo("/p/b.png", "b", noTime), false)).toBe(false);
  });
});
