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

async function isMissing(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return false;
  } catch {
    return true;
  }
}

/**
 * A photo moved to another folder looks removed when its old folder is scanned first. This gives its entry the
 * new path, with everything the user did to it. Returns false when there is no such entry.
 */
export async function restoreMovedPhoto(params: {
  filePath: string;
  contentHash: string;
  byteSize: number | null;
  libraryId: string;
}): Promise<boolean> {
  const { filePath, contentHash, byteSize, libraryId } = params;
  const candidates = getDesktopDatabase()
    .prepare(
      `SELECT source_path AS sourcePath, filename FROM media_items
       WHERE library_id = ? AND content_hash = ? AND deleted_at IS NOT NULL AND (byte_size IS NULL OR byte_size IS ?)
       ORDER BY deleted_at DESC`,
    )
    .all(libraryId, contentHash, byteSize) as Array<{ sourcePath: string; filename: string }>;
  const name = path.basename(filePath);
  const byLikelihood = [
    ...candidates.filter((candidate) => candidate.filename === name),
    ...candidates.filter((candidate) => candidate.filename !== name),
  ];
  for (const { sourcePath } of byLikelihood) {
    if (!(await isMissing(sourcePath))) continue;
    if (applyCatalogPathMoves([{ previousPath: sourcePath, newPath: filePath }], libraryId) > 0) return true;
  }
  return false;
}
