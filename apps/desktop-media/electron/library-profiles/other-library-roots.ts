import path from "node:path";
import { DEFAULT_LIBRARY_PROFILE_ID, type LibraryProfile } from "../../src/shared/library-profiles";
import { LIBRARY_SETTINGS_FILE_NAME, resolveLibraryDataDir } from "./library-files";
import { getOpenLibraryId } from "./library-operations";
import { readLibraryRootsFile } from "./library-settings-file";
import { loadLibraryRegistry } from "./registry";
import { readSharedRoots } from "./shared-roots-file";

export interface LibraryRoot {
  libraryName: string;
  folder: string;
}

async function readRootsOf(userDataPath: string, library: LibraryProfile): Promise<string[]> {
  if (library.id === DEFAULT_LIBRARY_PROFILE_ID) {
    const roots = await readSharedRoots(userDataPath);
    if (roots === null) {
      throw new Error("the settings file is damaged");
    }
    return roots.filter((root) => typeof root === "string");
  }
  const dataDir = resolveLibraryDataDir(userDataPath, library.dataDir);
  const read = await readLibraryRootsFile(path.join(dataDir, LIBRARY_SETTINGS_FILE_NAME), []);
  if (read.status === "ok") {
    return read.roots;
  }
  // A library that was never opened has no file yet.
  if (read.status === "missing" && library.initializedAt === null) {
    return [];
  }
  throw new Error(read.status === "unreadable" ? read.detail : `the folder list is ${read.status}`);
}

/** The folders of all other libraries, without removed ones. Never throws: what cannot be read gives a warning and does not count. */
export async function readOtherLibraryRoots(userDataPath: string): Promise<LibraryRoot[]> {
  let others: LibraryProfile[];
  try {
    const openLibraryId = getOpenLibraryId();
    others = loadLibraryRegistry(userDataPath).libraries.filter(
      (library) => library.removedAt === null && library.id !== openLibraryId,
    );
  } catch (error) {
    console.warn("[libraries] New folders are not compared with other libraries:", error);
    return [];
  }
  const rootsPerLibrary = await Promise.all(
    others.map(async (library): Promise<LibraryRoot[]> => {
      try {
        const roots = await readRootsOf(userDataPath, library);
        return roots.map((folder) => ({ libraryName: library.name, folder }));
      } catch (error) {
        console.warn(`[libraries] New folders are not compared with the library "${library.name}":`, error);
        return [];
      }
    }),
  );
  return rootsPerLibrary.flat();
}
