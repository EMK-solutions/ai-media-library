/**
 * Folders that contain at least one direct image/video file on disk (same notion as the quick-scan
 * walk’s `folderMediaLines`). Parent directories that only contain subfolders are excluded — they
 * never receive `metadata_scanned_at` from the metadata scan pipeline, so they must not count as
 * “missing full scan” in coverage math.
 */
/** Files the quick scan listed, split by whether their folder already has a full-scan stamp. */
export function countQuickAndFullScanMediaFiles(
  diskMedia: ReadonlyMap<string, { folderPath: string }>,
  folderMetadataScannedAtByPath: Readonly<Record<string, string | null>>,
): { quickScanMediaFileCount: number; fullScanMediaFileCount: number } {
  let quickScanMediaFileCount = 0;
  let fullScanMediaFileCount = 0;
  for (const meta of diskMedia.values()) {
    quickScanMediaFileCount += 1;
    if (folderMetadataScannedAtByPath[meta.folderPath] != null) {
      fullScanMediaFileCount += 1;
    }
  }
  return { quickScanMediaFileCount, fullScanMediaFileCount };
}

export function listFolderPathsWithDirectMediaOnDisk(
  allFolderPaths: readonly string[],
  folderMediaLines: ReadonlyMap<string, readonly string[]>,
): string[] {
  return allFolderPaths.filter((fp) => (folderMediaLines.get(fp) ?? []).length > 0);
}
