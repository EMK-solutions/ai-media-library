import fs from "node:fs";
import path from "node:path";

export const DATABASE_FILE_NAME = "desktop-media.db";
export const LIBRARY_SETTINGS_FILE_NAME = "library-settings.json";
export const LIBRARY_REGISTRY_FILE_NAME = "libraries.json";
export const LIBRARIES_FOLDER_NAME = "libraries";

export class MissingDatabaseFileError extends Error {
  constructor(readonly dbPath: string) {
    super(
      `The database file of this library is missing or empty: ${dbPath}. The app did not create a new one.`,
    );
    this.name = "MissingDatabaseFileError";
  }
}

/** Accepts both styles on every OS. `C:folder` and `\folder` depend on the current drive, so they do not count. */
function isAbsoluteDataDir(dataDir: string): boolean {
  return dataDir.startsWith("/") || dataDir.startsWith("\\\\") || /^[A-Za-z]:[\\/]/.test(dataDir);
}

function isWindowsStylePath(folder: string): boolean {
  return folder.includes("\\") || /^[A-Za-z]:/.test(folder);
}

export function isValidLibraryDataDir(dataDir: string): boolean {
  if (dataDir === "" || dataDir.includes("\0")) {
    return false;
  }
  if (dataDir === "." || isAbsoluteDataDir(dataDir)) {
    return true;
  }
  if (/[\\:]/.test(dataDir)) {
    return false;
  }
  return dataDir
    .split("/")
    .every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

export function resolveLibraryDataDir(userDataPath: string, dataDir: string): string {
  if (dataDir === ".") {
    return userDataPath;
  }
  if (isAbsoluteDataDir(dataDir)) {
    return dataDir;
  }
  const pathStyle = isWindowsStylePath(userDataPath) ? path.win32 : path.posix;
  return pathStyle.join(userDataPath, ...dataDir.split("/"));
}

/**
 * Whether this is a full path on the given OS. On Windows, Node also accepts `/mnt/x`, which
 * would mean a folder on the current drive.
 */
export function isUsableLibraryFolder(folder: string, platform: NodeJS.Platform): boolean {
  return platform === "win32" ? /^([A-Za-z]:[\\/]|\\\\|\/\/)/.test(folder) : folder.startsWith("/");
}

/** Equal for two spellings of one folder. Letter case does not count for Windows paths. */
export function getLibraryFolderKey(folder: string): string {
  if (isWindowsStylePath(folder)) {
    return path.win32.normalize(folder).replace(/\\+$/, "").toLowerCase();
  }
  return path.posix.normalize(folder).replace(/\/+$/, "");
}

/**
 * False for a missing, empty (0 bytes) or non-file entry. Other I/O errors are thrown.
 * An empty file counts as missing because SQLite would open it as a new database.
 */
export function hasDatabaseFile(dataDir: string): boolean {
  try {
    const stats = fs.statSync(path.join(dataDir, DATABASE_FILE_NAME));
    return stats.isFile() && stats.size > 0;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return false;
    }
    throw error;
  }
}
