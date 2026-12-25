import fs from "node:fs/promises";
import path from "node:path";
import { DEFAULT_LIBRARY_PROFILE_ID } from "../../src/shared/library-profiles";
import { writeFileAtomic } from "../lib/atomic-file";
import { getActiveLibrary, getActiveLibraryOpenState } from "./active-library";
import { LIBRARY_SETTINGS_FILE_NAME } from "./library-files";

const LIBRARY_SETTINGS_VERSION = 1;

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
  // Until the database is open, the folder may turn out to be missing, and a save would create it.
  return openState === "open"
    ? { kind: "library-file", filePath: path.join(active.dataDir, LIBRARY_SETTINGS_FILE_NAME) }
    : { kind: "keep" };
}

/** `null` for a missing file. Throws when the file is damaged or cannot be read. */
async function readLibraryRootsFile(filePath: string): Promise<string[] | null> {
  let text: string;
  try {
    text = await fs.readFile(filePath, "utf-8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
  const value = JSON.parse(text) as { libraryRoots?: unknown } | null;
  const roots = value?.libraryRoots;
  if (!Array.isArray(roots)) {
    throw new Error("it has no list of folders");
  }
  return roots.filter((root): root is string => typeof root === "string");
}

/** Never throws. `sharedRoots` are the roots in `media-settings.json`, which belong to the default library. */
export async function readActiveLibraryRoots(sharedRoots: string[]): Promise<string[]> {
  const active = getActiveLibrary();
  if (active === null) {
    return sharedRoots;
  }
  if (active.status === "failed") {
    return [];
  }
  if (active.profile.id === DEFAULT_LIBRARY_PROFILE_ID) {
    return sharedRoots;
  }
  const filePath = path.join(active.dataDir, LIBRARY_SETTINGS_FILE_NAME);
  try {
    return (await readLibraryRootsFile(filePath)) ?? [];
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.warn(`[libraries] The folder list could not be read: ${filePath} (${detail}).`);
    return [];
  }
}

export async function writeLibraryRootsFile(filePath: string, roots: string[]): Promise<void> {
  // A damaged or unreadable file counts as different, so it is replaced.
  const stored = await readLibraryRootsFile(filePath).catch(() => null);
  const isEqual =
    stored !== null &&
    stored.length === roots.length &&
    stored.every((root, index) => root === roots[index]);
  if (isEqual) {
    return;
  }
  const contents = { version: LIBRARY_SETTINGS_VERSION, libraryRoots: roots };
  await writeFileAtomic(filePath, `${JSON.stringify(contents, null, 2)}\n`);
}
