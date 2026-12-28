import path from "node:path";
import { isAnotherPhoto, type PhotoIdentity } from "./removed-photo";

/** Files above this size get no content hash during a scan. */
const MAX_HASH_BYTES = 128 * 1024 * 1024;

export interface CatalogPhoto extends PhotoIdentity {
  id: string;
  sourcePath: string;
  mtimeMs: number | null;
  starRating: number | null;
}

export interface FileOnDisk {
  path: string;
  contentHash: string | null;
  byteSize: number | null;
  mtimeMs: number | null;
}

export interface NameChange {
  photo: CatalogPhoto;
  newPath: string;
}

/** The same for two files with the same content. Of a large file, the exact size and time say that. */
export function contentKey(file: Omit<FileOnDisk, "path">): string | null {
  const { contentHash, byteSize, mtimeMs } = file;
  if (byteSize === null || byteSize <= MAX_HASH_BYTES) return contentHash?.trim() || null;
  return mtimeMs === null ? null : `${byteSize}:${Math.trunc(mtimeMs)}`;
}

function stemOf(filePath: string): string {
  const flavor = filePath.includes("\\") ? path.win32 : path.posix;
  return flavor.parse(filePath).name.toLowerCase();
}

/** True for names like "a.jpg" and "a-edited.jpg", "old_a.jpg" or "a.jpg" in another folder, but not "2" and "3". */
export function isNameVariant(first: string, second: string): boolean {
  const [short, long] = [stemOf(first), stemOf(second)].sort((a, b) => a.length - b.length);
  const isApart = (rest: string): boolean => !/[\p{L}\p{N}]/u.test(rest);
  if (short === long) return true;
  if (long.startsWith(short)) return isApart(long[short.length]);
  return long.endsWith(short) && isApart(long[long.length - short.length - 1]);
}

/**
 * True when a rated photo was replaced by an unrated edited copy of it, such as "a-edited.jpg" renamed to "a.jpg".
 * Photos of a burst can have the same capture time too, but their names differ otherwise.
 */
export function isEditedCopy(original: CatalogPhoto, copy: CatalogPhoto): boolean {
  if (!original.starRating || copy.starRating) return false;
  return !isAnotherPhoto(original, copy) && isNameVariant(original.sourcePath, copy.sourcePath);
}

/**
 * Finds photos whose name was taken by another one, and the photos that took it, such as after two files swapped
 * names. `unknown` are the files whose new content belongs to none of these photos, and `unmatched` are all files with
 * content that no other photo here has lost.
 * Photos whose old and new names are both free are left to `planCatalogHashMoves`.
 */
export function planNameChanges(params: {
  catalog: readonly CatalogPhoto[];
  /** Files that this scan has read. */
  files: readonly FileOnDisk[];
  /** All files on the disk, also those that the scan did not read. */
  diskPaths: ReadonlySet<string>;
}): { changes: NameChange[]; unknown: Array<{ photo: CatalogPhoto; file: FileOnDisk }>; unmatched: FileOnDisk[] } {
  const { catalog, files, diskPaths } = params;
  const photoAt = new Map(catalog.map((photo) => [photo.sourcePath, photo]));
  const replaced = new Set<CatalogPhoto>();
  const arrivals: Array<{ file: FileOnDisk; key: string; replaces: CatalogPhoto | undefined }> = [];
  for (const file of files) {
    const key = contentKey(file);
    const photo = photoAt.get(file.path);
    const known = photo && contentKey(photo);
    if (!key || known === key || (photo && !known)) continue;
    if (photo) replaced.add(photo);
    arrivals.push({ file, key, replaces: photo });
  }

  const wanted = new Map<string, CatalogPhoto[]>();
  for (const photo of catalog) {
    const key = replaced.has(photo) || !diskPaths.has(photo.sourcePath) ? contentKey(photo) : null;
    if (!key) continue;
    const sameContent = wanted.get(key);
    if (sameContent) sameContent.push(photo);
    else wanted.set(key, [photo]);
  }

  const changes: NameChange[] = [];
  const unknown: Array<{ photo: CatalogPhoto; file: FileOnDisk }> = [];
  const unmatched: FileOnDisk[] = [];
  // Names that were in use come first: for the free ones, `restoreMovedPhoto` still looks later.
  arrivals.sort((a, b) => Number(!a.replaces) - Number(!b.replaces));
  for (const { file, key, replaces } of arrivals) {
    const candidates = wanted.get(key) ?? [];
    if (candidates.length === 0) unmatched.push(file);
    const index = candidates.findIndex((photo) => replaces || replaced.has(photo));
    if (index === -1) {
      if (replaces) unknown.push({ photo: replaces, file });
      continue;
    }
    const [photo] = candidates.splice(index, 1);
    if (!replaces || !isEditedCopy(replaces, photo)) changes.push({ photo, newPath: file.path });
  }
  return { changes, unknown, unmatched };
}
