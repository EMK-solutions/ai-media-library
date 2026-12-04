import { describe, expect, it } from "vitest";
import {
  folderTreeFileScanCoverage,
  folderTreeFullScanCoverage,
  formatFolderTreeScanCoveragePercentDisplay,
  formatCoveragePercent,
} from "./folder-ai-summary-formatters";

describe("formatFolderTreeScanCoveragePercentDisplay", () => {
  it("shows 99% instead of rounded 100% when files still need catalog updates", () => {
    expect(formatFolderTreeScanCoveragePercentDisplay(2489, 2489, 3)).toBe("99%");
    expect(formatCoveragePercent(2489, 2489)).toBe("100%");
  });

  it("keeps true 100% when there are no pending file updates", () => {
    expect(formatFolderTreeScanCoveragePercentDisplay(2489, 2489, 0)).toBe("100%");
  });
});

describe("folderTreeFileScanCoverage", () => {
  it("counts a few files that still need a scan against the whole file total", () => {
    expect(
      folderTreeFileScanCoverage({
        quickScanMediaFileCount: 40545,
        fullScanMediaFileCount: 39869,
        filesMissingFingerprintCount: 0,
      }),
    ).toEqual({ filesTotal: 40545, filesCovered: 39869, filesMissingFullScan: 676 });
  });

  it("adds stamped files that have no fingerprint to the files that need a scan", () => {
    expect(
      folderTreeFileScanCoverage({
        quickScanMediaFileCount: 100,
        fullScanMediaFileCount: 100,
        filesMissingFingerprintCount: 2,
      }),
    ).toEqual({ filesTotal: 100, filesCovered: 98, filesMissingFullScan: 2 });
  });
});

describe("folderTreeFullScanCoverage", () => {
  it("counts a stamped folder that still has an unfingerprinted file as missing a full scan", () => {
    expect(
      folderTreeFullScanCoverage({
        treeFoldersWithDirectMediaOnDiskCount: 10,
        treeFoldersWithMetadataFolderScanCount: 10,
        foldersWithMissingFingerprintCount: 1,
      }),
    ).toEqual({ treeNeed: 10, treeCovered: 9, foldersMissingFullScan: 1 });
  });

  it("treats a file count without a folder count as one folder that still needs a full scan", () => {
    expect(
      folderTreeFullScanCoverage({
        treeFoldersWithDirectMediaOnDiskCount: 10,
        treeFoldersWithMetadataFolderScanCount: 10,
        filesMissingFingerprintCount: 4,
      }),
    ).toEqual({ treeNeed: 10, treeCovered: 9, foldersMissingFullScan: 1 });
  });

  it("adds fingerprint folders on top of folders that have no scan stamp", () => {
    expect(
      folderTreeFullScanCoverage({
        treeFoldersWithDirectMediaOnDiskCount: 10,
        treeFoldersWithMetadataFolderScanCount: 7,
        foldersWithMissingFingerprintCount: 2,
      }),
    ).toEqual({ treeNeed: 10, treeCovered: 5, foldersMissingFullScan: 5 });
  });
});
