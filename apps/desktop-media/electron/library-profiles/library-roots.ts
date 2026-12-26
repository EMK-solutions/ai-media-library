import path from "node:path";
import { DEFAULT_LIBRARY_PROFILE_ID } from "../../src/shared/library-profiles";
import {
  getActiveLibrary,
  getActiveLibraryOpenState,
  isActiveLibraryRootsProtected,
  markActiveLibraryRootsDamaged,
  protectActiveLibraryRoots,
  type ActiveLibraryState,
} from "./active-library";
import { LIBRARY_SETTINGS_FILE_NAME } from "./library-files";
import {
  readLibraryRootsFile,
  replaceLibraryRootsFile,
  type LibraryRootsFileRead,
} from "./library-settings-file";
import { dropForeignRoots } from "./root-overlap";

/** Libraries whose folder list was read as damaged, so the renderer holds an empty list, until a save replaced it. */
const librariesWithDamagedList = new WeakSet<ActiveLibraryState>();

/** Where a save puts `libraryRoots`. "shared" is `media-settings.json`; "keep" leaves the stored roots alone. */
export type LibraryRootsTarget =
  | { kind: "shared" }
  | { kind: "library-file"; filePath: string }
  | { kind: "keep" };

export function getLibraryRootsWriteTarget(): LibraryRootsTarget {
  const active = getActiveLibrary();
  if (active === null) {
    return { kind: "shared" };
  }
  // Checked before the open state, which stays "pending" when the list cannot be resolved.
  if (active.status === "failed") {
    return { kind: "keep" };
  }
  const openState = getActiveLibraryOpenState();
  if (active.profile.id === DEFAULT_LIBRARY_PROFILE_ID) {
    return openState === "failed" ? { kind: "keep" } : { kind: "shared" };
  }
  // The renderer keeps the folders of its first read, so a later good read does not lift this.
  if (isActiveLibraryRootsProtected()) {
    return { kind: "keep" };
  }
  // Until the database is open, the folder may turn out to be missing, and a save would create it.
  return openState === "open"
    ? { kind: "library-file", filePath: path.join(active.dataDir, LIBRARY_SETTINGS_FILE_NAME) }
    : { kind: "keep" };
}

/** The read, with a warning for each problem. A file that must not be replaced is protected from now on. */
async function readRootsAndProtect(filePath: string): Promise<LibraryRootsFileRead> {
  // Once protected, the list is not saved in this run, so waiting for a lock to end is not worth it.
  const read = await readLibraryRootsFile(filePath, isActiveLibraryRootsProtected() ? [] : undefined);
  if (read.status === "damaged") {
    const active = getActiveLibrary();
    if (active !== null) {
      librariesWithDamagedList.add(active);
    }
    console.warn(`[libraries] The folder list is damaged: ${filePath}. The next save keeps a copy of it.`);
  } else if (read.status === "unreadable" || read.status === "newer-version") {
    if (!isActiveLibraryRootsProtected()) {
      const detail = read.status === "unreadable" ? read.detail : "written by a newer version of the app";
      console.warn(
        `[libraries] The folder list could not be read: ${filePath} (${detail}). Changes to it are not saved until the app restarts.`,
      );
    }
    protectActiveLibraryRoots();
  }
  return read;
}

/**
 * Never throws. `sharedRoots` are the roots in `media-settings.json`, which belong to the default library,
 * or `null` when that file is damaged. A damaged list gives no roots, and the user is told.
 */
export async function readActiveLibraryRoots(sharedRoots: string[] | null): Promise<string[]> {
  const active = getActiveLibrary();
  if (active === null) {
    return sharedRoots ?? [];
  }
  if (active.status === "failed") {
    return [];
  }
  if (active.profile.id === DEFAULT_LIBRARY_PROFILE_ID) {
    if (sharedRoots === null) {
      markActiveLibraryRootsDamaged();
    }
    return sharedRoots ?? [];
  }
  const read = await readRootsAndProtect(path.join(active.dataDir, LIBRARY_SETTINGS_FILE_NAME));
  if (read.status === "damaged") {
    markActiveLibraryRootsDamaged();
  }
  return read.status === "ok" ? read.roots : [];
}

/**
 * Writes nothing when the roots are equal, when the stored ones cannot be read, or when they were repaired meanwhile.
 * Returns the roots without the new ones that belong to another library. Those are found only when the stored ones
 * are known, from the same read that decides about the write.
 */
export async function writeLibraryRootsFile(
  userDataPath: string,
  filePath: string,
  requestedRoots: string[],
): Promise<string[]> {
  const stored = await readRootsAndProtect(filePath);
  if (stored.status === "unreadable" || stored.status === "newer-version") {
    return requestedRoots;
  }
  const roots =
    stored.status === "damaged"
      ? requestedRoots
      : await dropForeignRoots(userDataPath, stored.status === "ok" ? stored.roots : [], requestedRoots);
  const isEqual =
    stored.status === "ok" &&
    stored.roots.length === roots.length &&
    stored.roots.every((root, index) => root === roots[index]);
  if (isEqual) {
    return roots;
  }
  const active = getActiveLibrary();
  if (stored.status === "ok" && active !== null && librariesWithDamagedList.has(active)) {
    console.warn(
      `[libraries] The damaged folder list was repaired: ${filePath}. Changes to it are not saved until the app restarts.`,
    );
    protectActiveLibraryRoots();
    return roots;
  }
  await replaceLibraryRootsFile(filePath, roots, stored.status === "damaged");
  if (active !== null) {
    librariesWithDamagedList.delete(active);
  }
  return roots;
}
