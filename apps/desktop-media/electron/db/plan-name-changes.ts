import path from "node:path";
import { MAX_HASH_BYTES, type PhotoIdentity } from "./removed-photo";

export interface CatalogPhoto extends PhotoIdentity {
  id: string;
  sourcePath: string;
  mtimeMs: number | null;
  starRating: number | null;
  width: number | null;
  height: number | null;
  /** 1 or 0, as SQLite stores it. */
  isRemoved: number;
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
  /** The photo that had this name before. */
  replaces: CatalogPhoto | undefined;
}

export function isLargeFile({ byteSize }: { byteSize: number | null }): boolean {
  return byteSize !== null && byteSize > MAX_HASH_BYTES;
}

/** The same for two files with the same content. Of a large file, the exact size and time say that. */
export function contentKey(file: Omit<FileOnDisk, "path">): string | null {
  const { contentHash, byteSize, mtimeMs } = file;
  if (!isLargeFile(file)) return contentHash?.trim() || null;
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

/** True for names that differ only in their numbers, like "IMG_2" and "IMG_3". */
function isOtherNumber(first: string, second: string): boolean {
  const [a, b] = [stemOf(first), stemOf(second)];
  return a !== b && a.replace(/\d+/g, "#") === b.replace(/\d+/g, "#");
}

type NamedPhoto = Pick<
  CatalogPhoto,
  "sourcePath" | "photoTakenAt" | "photoTakenPrecision" | "width" | "height" | "byteSize"
>;

/**
 * Correcting the capture time changes a file by less than this. Windows and ExifTool also drop or rewrite other data,
 * up to 44 KB in the real photos that were measured.
 */
const MAX_METADATA_BYTES = 64 * 1024;

/** True when the files seem to differ only in the information about the photo, and not in the picture. */
function isSamePicture(first: NamedPhoto, second: NamedPhoto): boolean {
  if (first.width === null || first.byteSize === null || second.byteSize === null) return false;
  if (first.width !== second.width || first.height !== second.height) return false;
  return Math.abs(first.byteSize - second.byteSize) <= MAX_METADATA_BYTES;
}

/**
 * Whether two files with different content are versions of one photo, for example before and after an edit. The
 * capture time decides when both have one, unless it was corrected. Photos of a burst share it, but only the numbers
 * in their names differ.
 */
export function isVersionOf(first: NamedPhoto, second: NamedPhoto, whenUnknown: boolean): boolean {
  const areTimesKnown = [first, second].every((photo) => photo.photoTakenAt && photo.photoTakenPrecision === "instant");
  if (areTimesKnown && first.photoTakenAt !== second.photoTakenAt) {
    return isSamePicture(first, second) && !isOtherNumber(first.sourcePath, second.sourcePath);
  }
  if (isNameVariant(first.sourcePath, second.sourcePath)) return true;
  if (isOtherNumber(first.sourcePath, second.sourcePath)) return false;
  return areTimesKnown || whenUnknown;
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
    changes.push({ photo, newPath: file.path, replaces });
  }
  return { changes, unknown, unmatched };
}
