import fs from "node:fs/promises";
import { applyCatalogPathMoves } from "./apply-catalog-path-moves";
import { getDesktopDatabase } from "./client";
import type { ObservedFileState } from "./file-identity";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { extractCatalogFileMetadata } from "./media-item-metadata";
import { isSameTime, readCatalog, readChangedOwners, readPhotoAt, toFileOnDisk } from "./name-change-catalog";
import {
  contentKey,
  isEditedCopy,
  isNameVariant,
  planNameChanges,
  type FileOnDisk,
  type NameChange,
} from "./plan-name-changes";
import { findMovedPhoto, setRemovedPhotoAside } from "./removed-photo";

/** False when the file changed after this scan had read it, for example while another scan was running. */
async function isUnchanged(file: FileOnDisk): Promise<boolean> {
  const stats = await fs.stat(file.path).catch(() => null);
  return !!stats && stats.size === file.byteSize && isSameTime(stats.mtimeMs, file.mtimeMs);
}

/** Leaves out changes to files that changed again, and then also those that need the name of such a photo. */
async function withCurrentFiles(
  changes: readonly NameChange[],
  fileAt: ReadonlyMap<string, FileOnDisk>,
): Promise<NameChange[]> {
  const checked = await Promise.all(
    changes.map(async (change) => ((await isUnchanged(fileAt.get(change.newPath)!)) ? change : null)),
  );
  let current = checked.filter((change) => change !== null);
  const planned = new Set(changes.map(({ photo }) => photo.sourcePath));
  for (;;) {
    const moving = new Set(current.map(({ photo }) => photo.sourcePath));
    const next = current.filter(({ newPath }) => !planned.has(newPath) || moving.has(newPath));
    if (next.length === current.length) return next;
    current = next;
  }
}

/** All in one step, because the photos need each other's names. */
function applyChanges(changes: readonly NameChange[], libraryId: string): number {
  const db = getDesktopDatabase();
  const markFound = db.prepare(`UPDATE media_items SET deleted_at = NULL, was_removed = 0 WHERE id = ?`);
  return db.transaction(() => {
    // Another scan can have done some of it already.
    const ready = changes.filter(({ photo, newPath }) => {
      const replaced = readPhotoAt(newPath, libraryId);
      const isDone = !!replaced && contentKey(replaced) === contentKey(photo);
      return !isDone && readPhotoAt(photo.sourcePath, libraryId)?.id === photo.id;
    });
    const asidePaths = ready.map(({ photo }) =>
      setRemovedPhotoAside({ id: photo.id, sourcePath: photo.sourcePath, libraryId }),
    );
    ready.forEach(({ photo, newPath }, index) => {
      const replaced = readPhotoAt(newPath, libraryId);
      if (replaced) setRemovedPhotoAside({ id: replaced.id, sourcePath: newPath, libraryId });
      const moved = applyCatalogPathMoves([{ previousPath: asidePaths[index], newPath }], libraryId);
      // Nothing is stored then. Without this, the photo would stay without a file.
      if (moved === 0) throw new Error("The new name of a photo is still in use");
      markFound.run(photo.id);
    });
    return ready.length;
  })();
}

/**
 * True when the photo was edited, and its new name belongs to a copy that was made before. The entry then stays with
 * the edited photo. Otherwise a new photo was put in its place, as when photos are renumbered to make room for one.
 */
async function isEditedAfterCopy({ photo, newPath }: NameChange): Promise<boolean> {
  if (isNameVariant(photo.sourcePath, newPath)) return true;
  const { photoTakenAt, photoTakenPrecision } = await extractCatalogFileMetadata(photo.sourcePath);
  return photoTakenAt !== null && photoTakenAt === photo.photoTakenAt && photoTakenPrecision === "instant";
}

/**
 * Lets photos keep their entry when files took each other's names since the last scan. Must run before the entries
 * are updated, because the old content hashes show which photo is which.
 */
export async function applyNameChanges(params: {
  rootFolderPath: string;
  diskPaths: readonly string[];
  observedByPath: Record<string, ObservedFileState | undefined>;
  libraryId?: string;
}): Promise<number> {
  const { rootFolderPath, observedByPath, libraryId = DEFAULT_LIBRARY_ID } = params;
  const files = new Map<string, FileOnDisk>();
  for (const state of Object.values(observedByPath)) if (state) files.set(state.currentPath, toFileOnDisk(state));
  const catalog = new Map(
    readCatalog(rootFolderPath, (filePath) => files.has(filePath), libraryId).map((photo) => [photo.id, photo]),
  );
  const diskPaths = new Set(params.diskPaths);
  const planAll = (): ReturnType<typeof planNameChanges> =>
    planNameChanges({ catalog: [...catalog.values()], files: [...files.values()], diskPaths });
  let plan = planAll();
  const searched = new Set<string>();
  for (let hasNew = true; hasNew; ) {
    hasNew = false;
    for (const file of plan.unmatched) {
      if (searched.has(`${file.path}:${file.contentHash}`)) continue;
      searched.add(`${file.path}:${file.contentHash}`);
      const owners = await readChangedOwners(file, files, libraryId);
      for (const photo of owners.catalog) catalog.set(photo.id, photo);
      for (const owned of owners.files) {
        files.set(owned.path, owned);
        diskPaths.add(owned.path);
        hasNew = true;
      }
    }
    if (hasNew) plan = planAll();
  }

  const changes: NameChange[] = [];
  const planned = new Set(plan.changes.map(({ photo }) => photo.id));
  const withUnknownContent = new Set<string>();
  for (const { photo, file } of plan.unknown) {
    // Most of these were edited. Otherwise the content belongs to a missing photo of another folder or a removed one.
    const source = await findMovedPhoto({ filePath: file.path, ...file, libraryId });
    const moved = source ? readPhotoAt(source, libraryId) : undefined;
    if (moved && !planned.has(moved.id) && !isEditedCopy(photo, moved)) {
      planned.add(moved.id);
      changes.push({ photo: moved, newPath: file.path });
    } else {
      withUnknownContent.add(photo.id);
    }
  }
  for (const change of plan.changes) {
    if (!withUnknownContent.has(change.photo.id) || !(await isEditedAfterCopy(change))) changes.push(change);
  }
  if (changes.length === 0) return 0;
  const current = await withCurrentFiles(changes, files);
  try {
    return applyChanges(current, libraryId);
  } catch (error) {
    console.error("[metadata-scan] could not follow photos to their new names:", error);
    return 0;
  }
}
