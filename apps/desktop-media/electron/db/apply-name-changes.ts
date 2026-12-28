import path from "node:path";
import type { CatalogPathMove } from "./apply-catalog-path-moves";
import type { ObservedFileState } from "./file-identity";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { chooseEntry } from "./join-edited-copy";
import { extractCatalogFileMetadata } from "./media-item-metadata";
import {
  readCatalog,
  readChangedOwners,
  readPhotoAt,
  toFileOnDisk,
} from "./name-change-catalog";
import {
  isVersionOf,
  planNameChanges,
  type FileOnDisk,
  type NameChange,
} from "./plan-name-changes";
import { findMovedPhoto } from "./removed-photo";
import { applyChanges, withCurrentFiles } from "./write-name-changes";

/**
 * True when the photo was edited, and its new name belongs to a copy that was made before. The entry then stays with
 * the edited photo. Otherwise a new photo was put in its place, as when photos are renumbered to make room for one.
 */
async function isEditedAfterCopy({ photo, newPath }: NameChange, byteSize: number | null): Promise<boolean> {
  const edited = await extractCatalogFileMetadata(photo.sourcePath);
  return isVersionOf(photo, { ...edited, byteSize, sourcePath: newPath }, true);
}

/**
 * Lets photos keep their entry when files took each other's names since the last scan. Must run before the entries
 * are updated, because the old content hashes show which photo is which. Returns the moves.
 */
export async function applyNameChanges(params: {
  rootFolderPath: string;
  diskPaths: readonly string[];
  observedByPath: Record<string, ObservedFileState | undefined>;
  libraryId?: string;
}): Promise<CatalogPathMove[]> {
  const { rootFolderPath, observedByPath, libraryId = DEFAULT_LIBRARY_ID } = params;
  const files = new Map<string, FileOnDisk>();
  for (const state of Object.values(observedByPath)) if (state) files.set(state.currentPath, toFileOnDisk(state));
  // Opening a folder does not scan its subfolders. Their photos must not count as missing.
  const listedFolders = new Set(params.diskPaths.map((filePath) => path.dirname(filePath)));
  const catalog = new Map(
    readCatalog(rootFolderPath, (filePath) => files.has(filePath), libraryId)
      .filter((photo) => listedFolders.has(path.dirname(photo.sourcePath)))
      .map((photo) => [photo.id, photo]),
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

  const candidates: NameChange[] = [];
  const planned = new Set(plan.changes.map(({ photo }) => photo.id));
  const withUnknownContent = new Map<string, number | null>();
  for (const { photo, file } of plan.unknown) {
    // Most of these were edited. Otherwise the content belongs to a missing photo of another folder or a removed one.
    const source = await findMovedPhoto({ filePath: file.path, ...file, libraryId });
    const moved = source ? readPhotoAt(source, libraryId) : undefined;
    if (moved && !planned.has(moved.id)) {
      planned.add(moved.id);
      candidates.push({ photo: moved, newPath: file.path, replaces: photo });
    } else {
      withUnknownContent.set(photo.id, file.byteSize);
    }
  }
  for (const change of plan.changes) {
    const newSize = withUnknownContent.get(change.photo.id);
    if (newSize === undefined || !(await isEditedAfterCopy(change, newSize))) candidates.push(change);
  }
  const moving = new Set(candidates.map(({ photo }) => photo.id));
  const entryOf = new Map(
    candidates.map((change) => [
      change,
      change.replaces && moving.has(change.replaces.id) ? "not a copy" : chooseEntry(change),
    ]),
  );
  if (candidates.length === 0) return [];
  const current = await withCurrentFiles(candidates, files);
  try {
    return applyChanges(current, entryOf, libraryId);
  } catch (error) {
    console.error("[metadata-scan] could not follow photos to their new names:", error);
    return [];
  }
}
