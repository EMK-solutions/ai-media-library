import { observeFiles } from "../db/file-identity";
import { reconcileFolder, type ReconcileFolderResult } from "../db/media-item-reconciliation";
import { listFolderImages, listFolderVideos } from "../fs-media";

/** False also when the folder cannot be read, for example because its drive is not connected. */
async function isEmptied(folderPath: string): Promise<boolean> {
  try {
    const lists = await Promise.all([listFolderImages(folderPath), listFolderVideos(folderPath)]);
    return lists.every((files) => files.length === 0);
  } catch {
    return false;
  }
}

/** Marks the photos of folders without any media files as removed. A scan has no entries for such folders. */
export async function reconcileEmptiedFolders(
  folderPaths: readonly string[],
  libraryId: string,
): Promise<ReconcileFolderResult["softDeletedItems"]> {
  const removed: ReconcileFolderResult["softDeletedItems"] = [];
  for (const folderPath of folderPaths) {
    if (!(await isEmptied(folderPath))) continue;
    await observeFiles([], folderPath, libraryId);
    removed.push(...reconcileFolder(folderPath, new Set(), libraryId).softDeletedItems);
  }
  return removed;
}
