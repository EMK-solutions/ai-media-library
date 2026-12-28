import fs from "node:fs/promises";
import { getDesktopDatabase } from "./client";
import { refreshObservedStateForPaths, type ObservedFileState } from "./file-identity";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { contentKey, isLargeFile, type CatalogPhoto, type FileOnDisk } from "./plan-name-changes";
import { SAME_LARGE_FILE } from "./removed-photo";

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
  const isLarge = isLargeFile(file);
  if (contentKey(file) === null) return found;
  const photos = getDesktopDatabase()
    .prepare(
      `SELECT ${PHOTO_COLUMNS} FROM media_items
       WHERE library_id = ? AND +deleted_at IS NULL AND ${isLarge ? SAME_LARGE_FILE : "content_hash = ?"} LIMIT 20`,
    )
    .all(libraryId, ...(isLarge ? [Math.trunc(file.mtimeMs ?? 0), file.byteSize] : [file.contentHash])) as CatalogPhoto[];
  for (const photo of photos) {
    const stats = await fs.stat(photo.sourcePath).catch(() => null);
    const known = readFiles.get(photo.sourcePath) ?? photo;
    if (!stats?.isFile() || (stats.size === known.byteSize && isSameTime(stats.mtimeMs, known.mtimeMs))) continue;
    const state = (await refreshObservedStateForPaths([photo.sourcePath], libraryId))[photo.sourcePath];
    const changed = state && toFileOnDisk(state);
    if (!changed || [null, contentKey(photo)].includes(contentKey(changed))) continue;
    found.catalog.push(photo);
    found.files.push(changed);
  }
  return found;
}

export function toFileOnDisk(state: ObservedFileState): FileOnDisk {
  return { path: state.currentPath, contentHash: state.strongHash, byteSize: state.fileSize, mtimeMs: state.mtimeMs };
}

/** Times are stored without fractions of a millisecond in one table and with them in the other. */
function isSameTime(first: number | null, second: number | null): boolean {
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

/** False when the file changed after this scan had read it, for example while another scan was running. */
export async function isUnchanged(file: FileOnDisk): Promise<boolean> {
  const stats = await fs.stat(file.path).catch(() => null);
  return !!stats && stats.size === file.byteSize && isSameTime(stats.mtimeMs, file.mtimeMs);
}

/** What the user did to a photo, except for its rating: an album, a tag or a named person. */
export function hasUserLinks(mediaItemId: string): boolean {
  const row = getDesktopDatabase()
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM media_album_items WHERE media_item_id = @id)
           OR EXISTS (SELECT 1 FROM media_item_tags WHERE media_item_id = @id)
           OR EXISTS (SELECT 1 FROM media_face_instances WHERE media_item_id = @id AND tag_id IS NOT NULL) AS isUsed`,
    )
    .get({ id: mediaItemId }) as { isUsed: number };
  return row.isUsed === 1;
}

/** Gives an unrated photo the rating of another entry, with the information who made it. */
export function copyStarRating(fromId: string, toId: string): void {
  getDesktopDatabase()
    .prepare(
      `UPDATE media_items SET (star_rating, star_rating_origin, file_star_rating) =
         (SELECT star_rating, star_rating_origin, file_star_rating FROM media_items WHERE id = ?)
       WHERE id = ?`,
    )
    .run(fromId, toId);
}
