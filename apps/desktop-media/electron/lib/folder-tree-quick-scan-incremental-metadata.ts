import path from "node:path";
import type { QuickScanMovedFileMatchMode } from "../../src/shared/ipc";
import { computeFolderTreeQuickScanDiff, type FolderTreeQuickScanDiff } from "./folder-tree-quick-scan-compute";
import { parentFolderForFilePath } from "./folder-tree-quick-scan-moves";

export interface IncrementalMetadataScanPlan {
  knownCatalogEntries: Array<{ folderPath: string; path: string; name: string }>;
  /** Full on-disk direct file paths per folder that needs reconciliation (incremental scan only). */
  incrementalReconcileObservedByFolder: Map<string, Set<string>>;
  /** Quick-scan pairs. The catalog row at previousPath is moved onto newPath before reconcile. */
  catalogMoves: Array<{ previousPath: string; newPath: string }>;
  /** Every media path still on disk under the scan root. */
  diskPaths: string[];
  /** Direct-media folders whose `metadata_scanned_at` is still empty. */
  unstampedFolderCount: number;
}

function catalogEntry(filePath: string): { folderPath: string; path: string; name: string } {
  const normalized = path.normalize(filePath);
  return {
    folderPath: parentFolderForFilePath(normalized),
    path: normalized,
    name: path.basename(normalized),
  };
}

function affectedFoldersFromDiff(diff: FolderTreeQuickScanDiff): Set<string> {
  const affected = new Set<string>();
  const add = (filePath: string): void => {
    affected.add(parentFolderForFilePath(path.normalize(filePath)));
  };
  for (const p of diff.finalNewPaths) add(p);
  for (const p of diff.modifiedPaths) add(p);
  for (const p of diff.deletedPaths) add(p);
  for (const m of diff.moves) {
    add(m.previousPath);
    add(m.newPath);
  }
  return affected;
}

function unstampedDirectMediaFolders(
  diff: Pick<FolderTreeQuickScanDiff, "pathsWithDirectMedia" | "folderMetadataScannedAtByPath">,
): string[] {
  return diff.pathsWithDirectMedia.filter((folder) => diff.folderMetadataScannedAtByPath[folder] == null);
}

function buildReconcileObservedByFolder(diff: FolderTreeQuickScanDiff): Map<string, Set<string>> {
  const reconcileObservedByFolder = new Map<string, Set<string>>();
  const affected = affectedFoldersFromDiff(diff);
  for (const folder of unstampedDirectMediaFolders(diff)) affected.add(folder);
  for (const folder of affected) {
    const set = new Set<string>();
    for (const [fullPath, meta] of diff.diskMedia) {
      if (meta.folderPath === folder) {
        set.add(fullPath);
      }
    }
    reconcileObservedByFolder.set(folder, set);
  }
  return reconcileObservedByFolder;
}

function pathsToUpsert(
  diff: Pick<FolderTreeQuickScanDiff, "finalNewPaths" | "modifiedPaths" | "moves">,
): Set<string> {
  const paths = new Set<string>();
  for (const p of diff.finalNewPaths) paths.add(path.normalize(p));
  for (const p of diff.modifiedPaths) paths.add(path.normalize(p));
  for (const m of diff.moves) paths.add(path.normalize(m.newPath));
  return paths;
}

/** Paths a changes-only scan should read. Move sources are omitted; the catalog row is retargeted instead. */
export function incrementalMetadataUpsertPaths(
  diff: Pick<FolderTreeQuickScanDiff, "finalNewPaths" | "modifiedPaths" | "moves">,
): string[] {
  return [...pathsToUpsert(diff)];
}

/**
 * Changed and moved files, every media file in a folder that has never received a full-scan stamp,
 * and cataloged files that still have no content hash.
 */
export function catchUpMetadataFilePaths(
  diff: Pick<
    FolderTreeQuickScanDiff,
    | "finalNewPaths"
    | "modifiedPaths"
    | "moves"
    | "diskMedia"
    | "pathsWithDirectMedia"
    | "folderMetadataScannedAtByPath"
    | "filesMissingFingerprint"
  >,
): string[] {
  const paths = pathsToUpsert(diff);
  const unstamped = new Set(unstampedDirectMediaFolders(diff));
  for (const [fullPath, meta] of diff.diskMedia) {
    if (unstamped.has(meta.folderPath)) paths.add(path.normalize(fullPath));
  }
  for (const filePath of diff.filesMissingFingerprint ?? []) paths.add(path.normalize(filePath));
  return [...paths];
}

/**
 * Builds a partial metadata scan over files the quick scan flagged, plus per-folder reconcile sets
 * so neighbors are not incorrectly soft-deleted.
 */
export async function buildIncrementalMetadataScanPlan(params: {
  rootFolderPath: string;
  libraryId?: string;
  movedMatchMode: QuickScanMovedFileMatchMode;
}): Promise<IncrementalMetadataScanPlan> {
  const diff = await computeFolderTreeQuickScanDiff(params);
  const knownCatalogEntries = catchUpMetadataFilePaths(diff).map((filePath) => catalogEntry(filePath));
  const incrementalReconcileObservedByFolder = buildReconcileObservedByFolder(diff);
  return {
    knownCatalogEntries,
    incrementalReconcileObservedByFolder,
    catalogMoves: diff.moves.map((move) => ({
      previousPath: move.previousPath,
      newPath: move.newPath,
    })),
    diskPaths: [...diff.diskMedia.keys()],
    unstampedFolderCount: unstampedDirectMediaFolders(diff).length,
  };
}
