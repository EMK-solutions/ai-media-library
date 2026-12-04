import type { FolderAiSummaryOverviewReport, FolderScanFreshness, FolderTreeScanSummary } from "../../shared/ipc";

function applyQuickScanFreshness(freshness: FolderScanFreshness, scan: FolderTreeScanSummary): FolderScanFreshness {
  const quickScan = scan.quickScan;
  const oldestFolderScanCompletedAt =
    quickScan != null && quickScan.ultraFoldersScanned > 0
      ? quickScan.treeFoldersWithDirectMediaOnDiskCount > 0
        ? quickScan.oldestMetadataFolderScanAtAmongWalkedFolders
        : freshness.oldestFolderScanCompletedAt
      : freshness.oldestFolderScanCompletedAt;
  return {
    ...freshness,
    folderTreeQuickScan: quickScan,
    oldestFolderScanCompletedAt,
  };
}

/** Copies the tree-scan walk onto both overview scopes. Safe to apply more than once. */
export function mergeFolderTreeScanIntoOverview(
  overview: FolderAiSummaryOverviewReport,
  scan: FolderTreeScanSummary,
): FolderAiSummaryOverviewReport {
  return {
    ...overview,
    hasDirectSubfolders: scan.hasDirectSubfolders,
    selectedWithSubfolders: {
      ...overview.selectedWithSubfolders,
      scanFreshness: applyQuickScanFreshness(overview.selectedWithSubfolders.scanFreshness, scan),
    },
    selectedDirectOnly: {
      ...overview.selectedDirectOnly,
      scanFreshness: applyQuickScanFreshness(overview.selectedDirectOnly.scanFreshness, scan),
    },
  };
}
