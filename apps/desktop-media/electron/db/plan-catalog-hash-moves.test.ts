import { describe, expect, it } from "vitest";
import { planCatalogHashMoves } from "./plan-catalog-hash-moves";

const HASH = "abc";

describe("planCatalogHashMoves", () => {
  it("points the missing catalog row at the renamed path", () => {
    expect(
      planCatalogHashMoves({
        catalog: [
          {
            id: "old",
            sourcePath: "C:\\Lib\\Old\\trip\\photo.jpg",
            contentHash: HASH,
            byteSize: 10,
          },
        ],
        diskFiles: [
          { path: "C:\\Lib\\New\\trip\\photo.jpg", contentHash: HASH, byteSize: 10 },
        ],
      }),
    ).toEqual([
      {
        previousPath: "C:\\Lib\\Old\\trip\\photo.jpg",
        newPath: "C:\\Lib\\New\\trip\\photo.jpg",
      },
    ]);
  });

  it("keeps a file that is still on disk and pairs only the missing copy", () => {
    expect(
      planCatalogHashMoves({
        catalog: [
          { id: "stay", sourcePath: "C:\\Lib\\keep\\photo.jpg", contentHash: HASH, byteSize: 4 },
          { id: "gone", sourcePath: "C:\\Lib\\Old\\day1\\photo.jpg", contentHash: HASH, byteSize: 4 },
        ],
        diskFiles: [
          { path: "C:\\Lib\\keep\\photo.jpg", contentHash: HASH, byteSize: 4 },
          { path: "C:\\Lib\\New\\day1\\photo.jpg", contentHash: HASH, byteSize: 4 },
        ],
      }),
    ).toEqual([
      { previousPath: "C:\\Lib\\Old\\day1\\photo.jpg", newPath: "C:\\Lib\\New\\day1\\photo.jpg" },
    ]);
  });

  it("does not pair copies that share only a file name", () => {
    expect(
      planCatalogHashMoves({
        catalog: [
          { id: "a", sourcePath: "C:\\OldA\\photo.jpg", contentHash: HASH, byteSize: 4 },
          { id: "b", sourcePath: "C:\\OldB\\photo.jpg", contentHash: HASH, byteSize: 4 },
        ],
        diskFiles: [
          { path: "C:\\NewA\\photo.jpg", contentHash: HASH, byteSize: 4 },
          { path: "C:\\NewB\\photo.jpg", contentHash: HASH, byteSize: 4 },
        ],
      }),
    ).toEqual([]);
  });
});
