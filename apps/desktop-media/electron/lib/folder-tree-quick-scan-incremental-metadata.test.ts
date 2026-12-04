import path from "node:path";
import { describe, expect, it } from "vitest";
import type { FolderTreeQuickScanMoveItem } from "../../src/shared/ipc";
import {
  catchUpMetadataFilePaths,
  incrementalMetadataUpsertPaths,
} from "./folder-tree-quick-scan-incremental-metadata";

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

function diskFile(
  folderPath: string,
  filename: string,
): [string, { mtime: number; size: number; folderPath: string; filename: string }] {
  return [path.join(folderPath, filename), { mtime: 1, size: 10, folderPath, filename }];
}

describe("catchUpMetadataFilePaths", () => {
  it("includes every file in a folder that has never been fully scanned", () => {
    const stamped = path.join("library", "Done");
    const missing = path.join("library", "Gap");
    const unchangedInGap = path.join(missing, "kept.jpg");
    const paths = catchUpMetadataFilePaths({
      finalNewPaths: [],
      modifiedPaths: [],
      moves: [],
      pathsWithDirectMedia: [stamped, missing],
      folderMetadataScannedAtByPath: {
        [stamped]: "2026-01-01T00:00:00.000Z",
        [missing]: null,
      },
      diskMedia: new Map([diskFile(stamped, "a.jpg"), diskFile(missing, "kept.jpg")]),
      filesMissingFingerprint: [],
    });
    expect(paths).toContain(path.normalize(unchangedInGap));
  });

  it("leaves a stamped folder out when none of its files changed", () => {
    const stamped = path.join("library", "Done");
    const paths = catchUpMetadataFilePaths({
      finalNewPaths: [],
      modifiedPaths: [],
      moves: [],
      pathsWithDirectMedia: [stamped],
      folderMetadataScannedAtByPath: { [stamped]: "2026-01-01T00:00:00.000Z" },
      diskMedia: new Map([diskFile(stamped, "a.jpg")]),
      filesMissingFingerprint: [],
    });
    expect(paths).not.toContain(path.normalize(path.join(stamped, "a.jpg")));
  });

  it("includes a stamped file that has no content hash", () => {
    const stamped = path.join("library", "Done");
    const video = path.join(stamped, "clip.mp4");
    const paths = catchUpMetadataFilePaths({
      finalNewPaths: [],
      modifiedPaths: [],
      moves: [],
      pathsWithDirectMedia: [stamped],
      folderMetadataScannedAtByPath: { [stamped]: "2026-01-01T00:00:00.000Z" },
      diskMedia: new Map([diskFile(stamped, "clip.mp4")]),
      filesMissingFingerprint: [video],
    });
    expect(paths).toContain(path.normalize(video));
  });
});
