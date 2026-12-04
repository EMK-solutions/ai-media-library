import { describe, expect, it } from "vitest";
import type { FolderAiSummaryOverviewReport, FolderTreeScanSummary } from "../../shared/ipc";
import { mergeFolderTreeScanIntoOverview } from "./merge-folder-tree-scan-overview";

function overview(): FolderAiSummaryOverviewReport {
  const scope = {
    folderPath: "C:/photos",
    recursive: true,
    totalImages: 2,
    totalVideos: 0,
    scanFreshness: {
      lastMetadataScanCompletedAt: "2026-01-01T00:00:00.000Z",
      oldestFolderScanCompletedAt: "2026-01-01T00:00:00.000Z",
      oldestMetadataExtractedAt: null,
      lastMetadataExtractedAt: null,
      scannedCount: 1,
      unscannedCount: 0,
      totalMedia: 1,
      folderTreeQuickScan: null,
    },
  };
  return {
    selectedWithSubfolders: scope,
    selectedDirectOnly: { ...scope, recursive: false },
    hasDirectSubfolders: false,
    subfolders: [],
  };
}

describe("mergeFolderTreeScanIntoOverview", () => {
  it("copies the walked-tree scan onto both scopes", () => {
    const scan: FolderTreeScanSummary = {
      hasDirectSubfolders: true,
      quickScan: {
        ultraFastScanMs: 1,
        normalScanMs: 1,
        normalTotalMs: 1,
        ultraChangedFolderCount: 0,
        ultraFoldersScanned: 4,
        ultraBaselineSeeded: true,
        treeFoldersWithDirectMediaOnDiskCount: 3,
        treeFoldersWithMetadataFolderScanCount: 3,
        oldestMetadataFolderScanAtAmongWalkedFolders: "2026-02-01T00:00:00.000Z",
        newFileCount: 0,
        modifiedFileCount: 0,
        deletedFileCount: 0,
        movedFileCount: 0,
        newOrModifiedFolderCount: 0,
        movedMatchModeUsed: "name-size",
        deletedSamplePaths: [],
        movedItems: [],
        newSamplePaths: [],
        modifiedSamplePaths: [],
        quickScanMediaFileCount: 0,
        fullScanMediaFileCount: 0,
        filesMissingFingerprintCount: 0,
        foldersWithMissingFingerprintCount: 0,
      },
    };
    const merged = mergeFolderTreeScanIntoOverview(overview(), scan);
    expect(merged.hasDirectSubfolders).toBe(true);
    expect(merged.selectedWithSubfolders.scanFreshness.oldestFolderScanCompletedAt).toBe("2026-02-01T00:00:00.000Z");
    expect(merged.selectedDirectOnly.scanFreshness.folderTreeQuickScan?.ultraFoldersScanned).toBe(4);
    expect(mergeFolderTreeScanIntoOverview(merged, scan).selectedWithSubfolders.scanFreshness.oldestFolderScanCompletedAt).toBe(
      "2026-02-01T00:00:00.000Z",
    );
  });
});
