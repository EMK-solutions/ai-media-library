import path from "node:path";
import { describe, expect, it } from "vitest";
import type { FolderTreeQuickScanMoveItem } from "../../src/shared/ipc";
import { incrementalMetadataUpsertPaths } from "./folder-tree-quick-scan-incremental-metadata";

function move(previousPath: string, newPath: string): FolderTreeQuickScanMoveItem {
  return {
    filename: path.basename(newPath),
    fromFolderPath: path.dirname(previousPath),
    toFolderPath: path.dirname(newPath),
    previousPath,
    newPath,
  };
}

describe("incrementalMetadataUpsertPaths", () => {
  it("reads the new path of a move and not the path that no longer exists", () => {
    const previous = path.join("library", "Old", "photo.jpg");
    const next = path.join("library", "New", "photo.jpg");
    const added = path.join("library", "New", "extra.jpg");
    const paths = incrementalMetadataUpsertPaths({
      finalNewPaths: [added],
      modifiedPaths: [],
      moves: [move(previous, next)],
    });
    expect(paths).toContain(path.normalize(next));
    expect(paths).toContain(path.normalize(added));
    expect(paths).not.toContain(path.normalize(previous));
  });
});
