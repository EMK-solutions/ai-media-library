import path from "node:path";
import { getActiveLibrary, getActiveLibraryDataDir } from "./active-library";
import { DATABASE_FILE_NAME } from "./library-files";

export interface ActiveDatabaseLocation {
  databaseFolderPath: string | null;
  dbPath: string | null;
}

/** Both are `null` when the active library could not be resolved. */
export function getActiveDatabaseLocation(userDataPath: string): ActiveDatabaseLocation {
  if (getActiveLibrary()?.status === "failed") {
    return { databaseFolderPath: null, dbPath: null };
  }
  const databaseFolderPath = getActiveLibraryDataDir(userDataPath);
  return { databaseFolderPath, dbPath: path.join(databaseFolderPath, DATABASE_FILE_NAME) };
}
