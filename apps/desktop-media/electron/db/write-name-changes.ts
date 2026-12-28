import { applyCatalogPathMoves, type CatalogPathMove } from "./apply-catalog-path-moves";
import { getDesktopDatabase } from "./client";
import { joinIntoCopy, joinIntoOriginal, type chooseEntry } from "./join-edited-copy";
import { isUnchanged, readPhotoAt } from "./name-change-catalog";
import { contentKey, type FileOnDisk, type NameChange } from "./plan-name-changes";
import { setRemovedPhotoAside } from "./removed-photo";

/** Leaves out changes to files that changed again, and then also those that need the name of such a photo. */
export async function withCurrentFiles(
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
export function applyChanges(
  changes: readonly NameChange[],
  entryOf: ReadonlyMap<NameChange, ReturnType<typeof chooseEntry>>,
  libraryId: string,
): CatalogPathMove[] {
  const db = getDesktopDatabase();
  const markFound = db.prepare(`UPDATE media_items SET deleted_at = NULL, was_removed = 0 WHERE id = ?`);
  return db.transaction(() => {
    // Another scan can have done some of it already.
    const possible = changes.filter(({ photo, newPath }) => {
      const replaced = readPhotoAt(newPath, libraryId);
      const isDone = !!replaced && contentKey(replaced) === contentKey(photo);
      return !isDone && readPhotoAt(photo.sourcePath, libraryId)?.id === photo.id;
    });
    const ready: NameChange[] = [];
    for (const change of possible) {
      const { photo, replaces } = change;
      const entry = replaces ? entryOf.get(change) : undefined;
      if (replaces && entry === "original") {
        joinIntoOriginal(photo, replaces, libraryId);
        continue;
      }
      if (replaces && entry === "copy") joinIntoCopy(photo, replaces);
      ready.push(change);
    }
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
    return ready.map(({ photo, newPath }) => ({ previousPath: photo.sourcePath, newPath }));
  })();
}
