import path from "node:path";
import { getDesktopDatabase } from "../db/client";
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

/** Most folders without files never had any. Reading this once is much faster than a search for each of them. */
function readFoldersWithEntries(libraryId: string): Set<string> {
  const rows = getDesktopDatabase()
    .prepare(`SELECT source_path FROM media_items WHERE library_id = ? AND deleted_at IS NULL`)
    .iterate(libraryId) as IterableIterator<{ source_path: string }>;
  const folders = new Set<string>();
  for (const row of rows) folders.add(path.dirname(row.source_path));
  return folders;
}

/** Marks the photos of folders without any media files as removed. A scan has no entries for such folders. */
export async function reconcileEmptiedFolders(
  folderPaths: readonly string[],
  libraryId: string,
): Promise<ReconcileFolderResult["softDeletedItems"]> {
  const removed: ReconcileFolderResult["softDeletedItems"] = [];
  if (folderPaths.length === 0) return removed;
  const foldersWithEntries = readFoldersWithEntries(libraryId);
  for (const folderPath of folderPaths) {
    if (!foldersWithEntries.has(folderPath) || !(await isEmptied(folderPath))) continue;
    await observeFiles([], folderPath, libraryId);
    removed.push(...reconcileFolder(folderPath, new Set(), libraryId).softDeletedItems);
  }
  return removed;
}
