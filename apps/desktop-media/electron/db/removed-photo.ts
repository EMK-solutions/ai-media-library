import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { applyCatalogPathMoves } from "./apply-catalog-path-moves";
import { readFileStats } from "../lib/file-stats";
import { getDesktopDatabase } from "./client";
import { computeStrongHashWithinSizeLimit } from "./file-identity";

export interface PhotoIdentity {
  contentHash: string | null;
  byteSize: number | null;
  photoTakenAt: string | null;
  photoTakenPrecision: string | null;
}

/**
 * For an entry whose file was missing for a while: true when the file that now has its path is another photo.
 * The same photo can come back edited. It then still has the same capture time.
 */
export function isAnotherPhoto(removed: PhotoIdentity, found: PhotoIdentity): boolean {
  const isOtherSize = removed.byteSize !== null && found.byteSize !== null && removed.byteSize !== found.byteSize;
  const isOtherContent =
    !!removed.contentHash && !!found.contentHash && removed.contentHash !== found.contentHash;
  if (!isOtherSize && !isOtherContent) return false;
  const hasSameCaptureTime =
    found.photoTakenPrecision === "instant" &&
    removed.photoTakenPrecision === "instant" &&
    found.photoTakenAt !== null &&
    found.photoTakenAt === removed.photoTakenAt;
  return !hasSameCaptureTime;
}

/**
 * Frees the path of a removed photo for another one. The entry stays deleted under a path that cannot exist,
 * with its rating, albums and AI results, so that `restoreMovedPhoto` can still find it.
 */
export function setRemovedPhotoAside(params: { id: string; sourcePath: string; libraryId: string }): string {
  const { id, sourcePath, libraryId } = params;
  const db = getDesktopDatabase();
  const now = new Date().toISOString();
  const asidePath = `${sourcePath}#removed-${randomUUID()}`;
  db.transaction(() => {
    db.prepare(
      `UPDATE media_items SET source_path = ?, deleted_at = COALESCE(deleted_at, ?), was_removed = 1, updated_at = ?
       WHERE id = ? AND library_id = ?`,
    ).run(asidePath, now, now, id, libraryId);
    db.prepare(
      `UPDATE media_item_sources
       SET source_path = ?, fs_object_id = NULL, status = 'deleted', deleted_at = COALESCE(deleted_at, ?), updated_at = ?
       WHERE library_id = ? AND source_path = ? AND media_item_id = ?`,
    ).run(asidePath, now, now, libraryId, sourcePath, id);
  })();
  return asidePath;
}

/** Frees a path from an entry without a content hash, unless the user did something with it. */
function setNewEntryAside(sourcePath: string, libraryId: string): void {
  const entry = getDesktopDatabase()
    .prepare(
      `SELECT id FROM media_items m
       WHERE library_id = ? AND source_path = ? AND content_hash IS NULL AND star_rating_origin IS NOT 'app'
         -- Older versions did not store who made a rating.
         AND NOT (star_rating_origin IS NULL AND COALESCE(star_rating, 0) > 0)
         AND NOT EXISTS (SELECT 1 FROM media_album_items a WHERE a.media_item_id = m.id)
         AND NOT EXISTS (SELECT 1 FROM media_item_tags t WHERE t.media_item_id = m.id)
         AND NOT EXISTS (SELECT 1 FROM media_face_instances f WHERE f.media_item_id = m.id AND f.tag_id IS NOT NULL)`,
    )
    .get(libraryId, sourcePath) as { id: string } | undefined;
  if (entry) setRemovedPhotoAside({ id: entry.id, sourcePath, libraryId });
}

/** The drive or network share of a path. On macOS and Linux, external drives are folders. */
export function driveOf(filePath: string): string {
  const mounted = /^\/(?:Volumes\/[^/]+|mnt\/[^/]+|(?:run\/)?media\/[^/]+\/[^/]+)/.exec(filePath);
  if (mounted) return mounted[0];
  const flavor = /^(?:[A-Za-z]:|\\\\)/.test(filePath) ? path.win32 : path.posix;
  return flavor.parse(filePath).root;
}

/** The size of a file or folder, or "missing". `null` when it cannot be read now, so it can still be there. */
async function sizeOnDisk(filePath: string): Promise<number | "missing" | null> {
  try {
    return (await fs.stat(filePath)).size;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    return code === "ENOENT" || code === "ENOTDIR" ? "missing" : null;
  }
}

async function isFolderThere(folderPath: string): Promise<boolean> {
  return typeof (await sizeOnDisk(folderPath)) === "number";
}

/** The folder of a photo, or the nearest one above it that exists. `null` when only the drive is left. */
async function nearestFolder(filePath: string): Promise<string | null> {
  const flavor = filePath.startsWith("/") ? path.posix : path.win32;
  const drive = flavor.resolve(driveOf(filePath));
  for (let folder = flavor.dirname(filePath); folder.length > drive.length; folder = flavor.dirname(folder)) {
    if (await isFolderThere(folder)) return folder;
  }
  return null;
}

interface MovedPhotoCandidate {
  sourcePath: string;
  filename: string;
  wasRemoved: number;
  /** The drive it was on when a scan last read it. `null` when not known. */
  volumeId: string | null;
}

/**
 * `null` when it is not known. On macOS and Linux, a drive can get another ID each time it is connected.
 * `folder` is the nearest one, not the drive: a folder can be a link to another drive.
 */
async function isSameDrive(folder: string, volumeId: string | null): Promise<boolean | null> {
  const drive = await readFileStats(folder).catch(() => null);
  if (!drive?.volumeId || !volumeId) return null;
  if (drive.volumeId === volumeId) return true;
  return process.platform === "win32" ? false : null;
}

async function isGone(
  candidate: MovedPhotoCandidate,
  { byteSize, contentHash }: Pick<MovedPhotoSearch, "byteSize" | "contentHash">,
): Promise<boolean> {
  const { sourcePath, wasRemoved, volumeId } = candidate;
  const size = await sizeOnDisk(sourcePath);
  if (size === null) return false;
  // Another photo can have taken the name, before a scan has read it.
  if (size !== "missing") {
    if (wasRemoved !== 1 || byteSize === null) return false;
    if (size !== byteSize) return true;
    const hash = await computeStrongHashWithinSizeLimit(sourcePath, size);
    return hash !== null && contentHash !== null && hash !== contentHash;
  }
  // While the drive is not connected, the photo can still be there. A scan has already missed a removed one.
  if (!(await isFolderThere(driveOf(sourcePath)))) return false;
  const folder = await nearestFolder(sourcePath);
  const isSame = await isSameDrive(folder ?? driveOf(sourcePath), volumeId);
  // Without an ID, only the drive being there says little: another one can have the same letter.
  return isSame ?? (wasRemoved === 1 || folder !== null);
}

/** Of many identical files, only the likeliest are looked for on the disk. */
const MAX_CANDIDATES = 20;

/** How many folders, from the file name upwards, two paths have in common. */
function sharedTail(a: string, b: string): number {
  const left = a.split(/[\\/]+/).reverse();
  const right = b.split(/[\\/]+/).reverse();
  const difference = left.findIndex((part, index) => part !== right[index]);
  return difference === -1 ? left.length : difference;
}

export interface MovedPhotoSearch {
  filePath: string;
  contentHash: string | null;
  byteSize: number | null;
  mtimeMs: number | null;
  libraryId: string;
}

/** Above this size, a file has no content hash in its first scan. Its exact size and time identify it. */
export const MAX_HASH_BYTES = 128 * 1024 * 1024;

/** Needs the time without fractions, and the size. The last condition lets SQLite use the index for large files. */
export const SAME_LARGE_FILE = `CAST(file_mtime_ms AS INTEGER) = ? AND byte_size = ? AND byte_size > ${MAX_HASH_BYTES}`;

/**
 * A photo that was moved to another folder looks like a new one there, and like a removed one in its old folder.
 * Returns the path of its entry, or `null` when there is none.
 */
export async function findMovedPhoto(params: MovedPhotoSearch): Promise<string | null> {
  const { filePath, contentHash, byteSize, mtimeMs, libraryId } = params;
  const isLarge = byteSize !== null && byteSize > MAX_HASH_BYTES;
  if (isLarge ? mtimeMs === null : !contentHash) return null;
  // The "+" keeps SQLite from reading all removed photos through the index on deleted_at.
  const candidates = getDesktopDatabase()
    .prepare(
      `SELECT source_path AS sourcePath, filename, (was_removed = 1 OR deleted_at IS NOT NULL) AS wasRemoved,
              -- IDs of older versions can be rounded, see "033_exact_file_ids".
              (SELECT CASE WHEN f.os_file_id LIKE '~%' THEN NULL ELSE f.volume_id END FROM fs_objects f
               WHERE f.library_id = media_items.library_id AND f.current_path = media_items.source_path) AS volumeId
       FROM media_items
       WHERE library_id = ? AND source_path <> ?
         AND ${isLarge ? SAME_LARGE_FILE : "content_hash = ? AND (byte_size IS NULL OR byte_size IS ?)"}
       ORDER BY +deleted_at DESC`,
    )
    .all(libraryId, filePath, isLarge ? Math.trunc(mtimeMs ?? 0) : contentHash, byteSize) as MovedPhotoCandidate[];
  const likelihood = ({ sourcePath, filename }: MovedPhotoCandidate): number =>
    sharedTail(sourcePath.replace(/[^\\/]+$/, filename), filePath);
  const byLikelihood = [...candidates]
    .sort((a, b) => b.wasRemoved - a.wasRemoved || likelihood(b) - likelihood(a))
    .slice(0, MAX_CANDIDATES);
  for (const candidate of byLikelihood) {
    if (await isGone(candidate, params)) return candidate.sourcePath;
  }
  return null;
}

/** Gives the entry of a moved photo its new path, with everything the user did to it. False when there is none. */
export async function restoreMovedPhoto(params: MovedPhotoSearch): Promise<boolean> {
  const previousPath = await findMovedPhoto(params);
  if (previousPath === null) return false;
  setNewEntryAside(params.filePath, params.libraryId);
  return applyCatalogPathMoves([{ previousPath, newPath: params.filePath }], params.libraryId) > 0;
}
