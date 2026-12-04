import type { FolderAiPipelineCounts, FolderGeoLocationDetailsCoverage } from "../../shared/ipc";

/** Last path segment for display (Windows or POSIX). */
export function folderDisplayNameFromPath(folderPath: string): string {
  const trimmed = folderPath.replace(/[/\\]+$/, "");
  const parts = trimmed.split(/[/\\]/);
  const last = parts[parts.length - 1]?.trim();
  return last || trimmed || folderPath;
}

/** Integer with space as thousands separator (e.g. 23 000). */
export function formatGroupedInt(value: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 })
    .format(value)
    .replace(/\u202f|\u00a0/g, " ");
}

/** Partial %: integer when >=1%; one decimal when floored value is 0 but progress > 0. */
export function formatPartialPercent(doneCount: number, totalCount: number): string {
  if (totalCount <= 0) return "0%";
  const raw = (doneCount / totalCount) * 100;
  const floored = Math.floor(raw);
  if (floored === 0 && raw > 0) {
    return `${raw.toFixed(1)}%`;
  }
  return `${floored}%`;
}

export function formatCoveragePercent(doneCount: number, totalCount: number): string {
  if (totalCount <= 0) return "0%";
  return formatPartialPercent(doneCount, totalCount);
}

/**
 * Folder coverage the scan card shows. Folders that still contain a file with no fingerprint
 * count as not fully scanned, on top of folders that have no scan stamp.
 */
export function folderTreeFullScanCoverage(input: {
  treeFoldersWithDirectMediaOnDiskCount: number;
  treeFoldersWithMetadataFolderScanCount: number;
  filesMissingFingerprintCount?: number;
  foldersWithMissingFingerprintCount?: number;
}): { treeNeed: number; treeCovered: number; foldersMissingFullScan: number } {
  const treeNeed = input.treeFoldersWithDirectMediaOnDiskCount;
  const fingerprintFolders =
    input.foldersWithMissingFingerprintCount ?? ((input.filesMissingFingerprintCount ?? 0) > 0 ? 1 : 0);
  const treeCovered = Math.max(input.treeFoldersWithMetadataFolderScanCount - fingerprintFolders, 0);
  return {
    treeNeed,
    treeCovered,
    foldersMissingFullScan: Math.max(treeNeed - treeCovered, 0),
  };
}

/**
 * File coverage the scan card uses for its percent, color, and main lines.
 * A file still needs a full scan when its folder has no stamp, or its fingerprint is missing.
 */
export function folderTreeFileScanCoverage(input: {
  quickScanMediaFileCount: number;
  fullScanMediaFileCount: number;
  filesMissingFingerprintCount?: number;
}): { filesTotal: number; filesCovered: number; filesMissingFullScan: number } {
  const filesTotal = input.quickScanMediaFileCount;
  const filesMissingFullScan =
    Math.max(filesTotal - input.fullScanMediaFileCount, 0) + (input.filesMissingFingerprintCount ?? 0);
  return {
    filesTotal,
    filesCovered: Math.max(filesTotal - filesMissingFullScan, 0),
    filesMissingFullScan,
  };
}

/**
 * Folder tree scan card: when there are pending catalog updates but file coverage rounds to 100%, avoid showing a misleading "100%" in a warning state.
 */
export function formatFolderTreeScanCoveragePercentDisplay(
  treeCovered: number,
  treeNeed: number,
  filesToAddOrUpdateCount: number,
): string {
  if (treeNeed <= 0) return "100%";
  const pct = formatCoveragePercent(treeCovered, Math.max(treeNeed, 1));
  if (filesToAddOrUpdateCount > 0 && pct === "100%") {
    return "99%";
  }
  return pct;
}

export function pipelineIsComplete(pipeline: FolderAiPipelineCounts): boolean {
  return pipeline.totalImages > 0 && pipeline.doneCount + pipeline.failedCount === pipeline.totalImages;
}

export function locationDetailsAsPipeline(
  details: FolderGeoLocationDetailsCoverage,
): FolderAiPipelineCounts {
  return {
    doneCount: details.doneCount,
    failedCount: 0,
    totalImages: details.totalWithGps,
    label: details.label,
  };
}
