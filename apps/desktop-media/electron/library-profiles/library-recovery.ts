import fs from "node:fs";
import path from "node:path";
import { DEFAULT_LIBRARY_PROFILE_ID, type LibraryProfile } from "../../src/shared/library-profiles";
import { hasDatabaseFile, LIBRARIES_FOLDER_NAME } from "./library-files";
import { isValidLibraryId } from "./registry-format";

const RECOVERED_LIBRARY_NAME = "Recovered library";

function listLibraryFolderNames(userDataPath: string): string[] {
  try {
    return fs.readdirSync(path.join(userDataPath, LIBRARIES_FOLDER_NAME)).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

/**
 * Entries for the library folders on disk that have a database. Only for use without a list:
 * their names and whether they were removed are not known any more.
 */
export function findUnlistedLibraries(userDataPath: string, now: string): LibraryProfile[] {
  const ids: string[] = [];
  for (const id of listLibraryFolderNames(userDataPath)) {
    const folder = path.join(userDataPath, LIBRARIES_FOLDER_NAME, id);
    if (!isValidLibraryId(id) || !hasDatabaseFile(folder)) {
      continue;
    }
    if (id === DEFAULT_LIBRARY_PROFILE_ID) {
      console.warn(`[libraries] ${folder} cannot be added back, because the default library has the same ID.`);
      continue;
    }
    ids.push(id);
  }
  return ids.map((id, index) => ({
    id,
    name: index === 0 ? RECOVERED_LIBRARY_NAME : `${RECOVERED_LIBRARY_NAME} ${index + 1}`,
    dataDir: `${LIBRARIES_FOLDER_NAME}/${id}`,
    createdAt: now,
    initializedAt: now,
    removedAt: null,
  }));
}

/** Never throws: without a list the app starts with the default library in any case. */
export function warnAboutUnlistedLibraries(userDataPath: string, now: string): void {
  try {
    const ids = findUnlistedLibraries(userDataPath, now).map((library) => library.id);
    if (ids.length > 0) {
      console.warn(
        `[libraries] The list of libraries is missing, but there are library folders: ${ids.join(", ")}. They are added back when the list is next written.`,
      );
    }
  } catch (error) {
    console.warn("[libraries] The library folders could not be checked:", error);
  }
}
