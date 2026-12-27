import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { applyCatalogPathMoves } from "./apply-catalog-path-moves";
import { getDesktopDatabase } from "./client";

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
export function setRemovedPhotoAside(params: { id: string; sourcePath: string; libraryId: string }): void {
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
}

/** The drive or network share of a path. On macOS and Linux, external drives are folders. */
export function driveOf(filePath: string): string {
  const mounted = /^\/(?:Volumes\/[^/]+|mnt\/[^/]+|(?:run\/)?media\/[^/]+\/[^/]+)/.exec(filePath);
  if (mounted) return mounted[0];
  const flavor = /^(?:[A-Za-z]:|\\\\)/.test(filePath) ? path.win32 : path.posix;
  return flavor.parse(filePath).root;
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** False while the drive is not connected: the photo can still be there. */
async function isGone(filePath: string): Promise<boolean> {
  return !(await exists(filePath)) && (await exists(driveOf(filePath)));
}

/** How many folders, from the file name upwards, two paths have in common. */
function sharedTail(a: string, b: string): number {
  const left = a.split(/[\\/]+/).reverse();
  const right = b.split(/[\\/]+/).reverse();
  const difference = left.findIndex((part, index) => part !== right[index]);
  return difference === -1 ? left.length : difference;
}

/**
 * A photo that was moved to another folder looks like a new one there, and like a removed one in its old folder.
 * This gives its entry the new path, with everything the user did to it. Returns false when there is no such entry.
 */
export async function restoreMovedPhoto(params: {
  filePath: string;
  contentHash: string;
  byteSize: number | null;
  libraryId: string;
}): Promise<boolean> {
  const { filePath, contentHash, byteSize, libraryId } = params;
  // The "+" keeps SQLite from reading all removed photos through the index on deleted_at.
  const candidates = getDesktopDatabase()
    .prepare(
      `SELECT source_path AS sourcePath, filename FROM media_items
       WHERE library_id = ? AND content_hash = ? AND (byte_size IS NULL OR byte_size IS ?)
       ORDER BY +deleted_at DESC`,
    )
    .all(libraryId, contentHash, byteSize) as Array<{ sourcePath: string; filename: string }>;
  const likelihood = ({ sourcePath, filename }: { sourcePath: string; filename: string }): number =>
    sharedTail(sourcePath.replace(/[^\\/]+$/, filename), filePath);
  const byLikelihood = [...candidates].sort((a, b) => likelihood(b) - likelihood(a));
  for (const { sourcePath } of byLikelihood) {
    if (!(await isGone(sourcePath))) continue;
    if (applyCatalogPathMoves([{ previousPath: sourcePath, newPath: filePath }], libraryId) > 0) return true;
  }
  return false;
}
