import { describe, expect, it } from "vitest";
import { pairRenamedCatalogRows, type CatalogRestoreCandidate } from "./restore-renamed-catalog-pairs";

function row(partial: CatalogRestoreCandidate): CatalogRestoreCandidate {
  return partial;
}

describe("pairRenamedCatalogRows", () => {
  it("pairs a renamed folder when the hash and file name match", () => {
    const result = pairRenamedCatalogRows(
      [
        row({
          id: "old",
          sourcePath: "C:\\Lib\\OldName\\trip\\photo.jpg",
          contentHash: "abc",
          byteSize: 10,
        }),
      ],
      [
        row({
          id: "new",
          sourcePath: "C:\\Lib\\NewName\\trip\\photo.jpg",
          contentHash: "abc",
          byteSize: 10,
        }),
      ],
    );
    expect(result.ambiguous).toBe(0);
    expect(result.pairs).toEqual([
      {
        deletedId: "old",
        createdId: "new",
        deletedPath: "C:\\Lib\\OldName\\trip\\photo.jpg",
        createdPath: "C:\\Lib\\NewName\\trip\\photo.jpg",
      },
    ]);
  });

  it("keeps same-named files in different subfolders on their own paths", () => {
    const result = pairRenamedCatalogRows(
      [
        row({ id: "d1", sourcePath: "C:\\Lib\\Old\\day1\\IMG_0001.jpg", contentHash: "h", byteSize: 5 }),
        row({ id: "d2", sourcePath: "C:\\Lib\\Old\\day2\\IMG_0001.jpg", contentHash: "h", byteSize: 5 }),
      ],
      [
        row({ id: "n2", sourcePath: "C:\\Lib\\New\\day2\\IMG_0001.jpg", contentHash: "h", byteSize: 5 }),
        row({ id: "n1", sourcePath: "C:\\Lib\\New\\day1\\IMG_0001.jpg", contentHash: "h", byteSize: 5 }),
      ],
    );
    expect(result.ambiguous).toBe(0);
    expect(result.pairs.map((pair) => [pair.deletedId, pair.createdId]).sort()).toEqual([
      ["d1", "n1"],
      ["d2", "n2"],
    ]);
  });

  it("leaves copies ambiguous when only the file name matches", () => {
    const result = pairRenamedCatalogRows(
      [
        row({ id: "d1", sourcePath: "C:\\OldA\\photo.jpg", contentHash: "h", byteSize: 5 }),
        row({ id: "d2", sourcePath: "C:\\OldB\\photo.jpg", contentHash: "h", byteSize: 5 }),
      ],
      [
        row({ id: "n1", sourcePath: "C:\\NewA\\photo.jpg", contentHash: "h", byteSize: 5 }),
        row({ id: "n2", sourcePath: "C:\\NewB\\photo.jpg", contentHash: "h", byteSize: 5 }),
      ],
    );
    expect(result.pairs).toEqual([]);
    expect(result.ambiguous).toBe(2);
  });

  it("skips a different hash or a different byte size", () => {
    const deleted = [
      row({ id: "old", sourcePath: "C:\\Old\\a.jpg", contentHash: "aaa", byteSize: 5 }),
    ];
    expect(
      pairRenamedCatalogRows(deleted, [
        row({ id: "new", sourcePath: "C:\\New\\a.jpg", contentHash: "bbb", byteSize: 5 }),
      ]).pairs,
    ).toEqual([]);
    expect(
      pairRenamedCatalogRows(deleted, [
        row({ id: "new", sourcePath: "C:\\New\\a.jpg", contentHash: "aaa", byteSize: 9 }),
      ]).pairs,
    ).toEqual([]);
  });
});
