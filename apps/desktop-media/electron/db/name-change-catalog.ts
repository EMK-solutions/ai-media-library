import fs from "node:fs/promises";
import { getDesktopDatabase } from "./client";
import { refreshObservedStateForPaths, type ObservedFileState } from "./file-identity";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { contentKey, type CatalogPhoto, type FileOnDisk } from "./plan-name-changes";

const PHOTO_COLUMNS = `id, source_path AS sourcePath, content_hash AS contentHash, byte_size AS byteSize,
  file_mtime_ms AS mtimeMs, photo_taken_at AS photoTakenAt, photo_taken_precision AS photoTakenPrecision,
  star_rating AS starRating`;

/** The active photos, and the removed ones whose name a file on the disk has now. */
export function readCatalog(rootFolderPath: string, isOnDisk: (filePath: string) => boolean, libraryId: string): CatalogPhoto[] {
  const separator = rootFolderPath.includes("\\") ? "\\" : "/";
  const prefix = rootFolderPath.endsWith(separator) ? rootFolderPath : `${rootFolderPath}${separator}`;
  const rows = getDesktopDatabase()
    .prepare(
      `SELECT ${PHOTO_COLUMNS}, deleted_at IS NOT NULL AS isRemoved FROM media_items
       WHERE library_id = ? AND instr(source_path, ?) = 1`,
    )
    .all(libraryId, prefix) as Array<CatalogPhoto & { isRemoved: number }>;
  return rows.filter((row) => !row.isRemoved || isOnDisk(row.sourcePath));
}

/** Photos and the files that are compared with them. */
interface NameState {
  catalog: CatalogPhoto[];
  files: FileOnDisk[];
}

export function readPhotoAt(sourcePath: string, libraryId: string): CatalogPhoto | undefined {
  return getDesktopDatabase()
    .prepare(`SELECT ${PHOTO_COLUMNS} FROM media_items WHERE library_id = ? AND source_path = ?`)
    .get(libraryId, sourcePath) as CatalogPhoto | undefined;
}

/**
 * Photos with this content whose own file is still there but has other content now, with that file read again. The
 * scan did not know this when the photo is in a folder that is not scanned, or when its file changed after the scan
 * had read it.
 */
export async function readChangedOwners(
  file: FileOnDisk,
  readFiles: ReadonlyMap<string, FileOnDisk>,
  libraryId: string,
): Promise<NameState> {
  const found: NameState = { catalog: [], files: [] };
  if (!file.contentHash || contentKey(file) !== file.contentHash) return found;
  const photos = getDesktopDatabase()
    .prepare(
      `SELECT ${PHOTO_COLUMNS} FROM media_items WHERE library_id = ? AND content_hash = ? AND +deleted_at IS NULL LIMIT 20`,
    )
    .all(libraryId, file.contentHash) as CatalogPhoto[];
  for (const photo of photos) {
    const stats = await fs.stat(photo.sourcePath).catch(() => null);
    const known = readFiles.get(photo.sourcePath) ?? photo;
    if (!stats?.isFile() || (stats.size === known.byteSize && isSameTime(stats.mtimeMs, known.mtimeMs))) continue;
    const state = (await refreshObservedStateForPaths([photo.sourcePath], libraryId))[photo.sourcePath];
    if (!state?.strongHash || state.strongHash === photo.contentHash) continue;
    found.catalog.push(photo);
    found.files.push(toFileOnDisk(state));
  }
  return found;
}

export function toFileOnDisk(state: ObservedFileState): FileOnDisk {
  return { path: state.currentPath, contentHash: state.strongHash, byteSize: state.fileSize, mtimeMs: state.mtimeMs };
}

/** Times are stored without fractions of a millisecond in one table and with them in the other. */
export function isSameTime(first: number | null, second: number | null): boolean {
  return first !== null && second !== null && Math.trunc(first) === Math.trunc(second);
}

/** Photos that lost their name to another one since then, and whose file was not found under another name. */
export function listPhotosWithoutName(sinceIso: string, libraryId = DEFAULT_LIBRARY_ID): Array<{ id: string; sourcePath: string }> {
  const rows = getDesktopDatabase()
    .prepare(
      `SELECT id, source_path AS sourcePath FROM media_items
       WHERE library_id = ? AND deleted_at >= ? AND content_hash IS NOT NULL AND instr(source_path, '#removed-') > 0`,
    )
    .all(libraryId, sinceIso) as Array<{ id: string; sourcePath: string }>;
  return rows.map(({ id, sourcePath }) => ({ id, sourcePath: sourcePath.replace(/#removed-[0-9a-f-]+$/, "") }));
}
