import type { FolderRecordsRequest } from "../../src/shared/folder-records-ipc";
import { createFolderScope, type FolderScope } from "../lib/folder-scope";

export interface FolderScopeDeps {
  /** Rejects when the list cannot be read. */
  readStoredRoots: () => Promise<string[]>;
  /** True when the stored list is not known. Asked after the read, because the read finds it out. */
  isRootsListProtected: () => boolean;
  /** The folder behind links and mapped drives. `null` when it cannot be found in a short time. Never rejects. */
  findRealPath: (folder: string) => Promise<string | null>;
}

/**
 * The last real path of each folder. A drive can answer when the files are counted and be too slow when
 * they are deleted. Then more would be deleted than the dialog said.
 */
const lastRealPaths = new Map<string, string>();

async function readRealPath(folder: string, deps: FolderScopeDeps): Promise<string | null> {
  const realPath = await deps.findRealPath(folder);
  if (realPath !== null) lastRealPaths.set(folder, realPath);
  return realPath ?? lastRealPaths.get(folder) ?? null;
}

/**
 * The files whose records go with the folder. null when the other folders of the library are not known:
 * then nobody can say which files they cover. A folder without a real path is compared by its text only,
 * so that a drive that is off does not block the removal of another folder.
 */
export async function readFolderScope(
  request: FolderRecordsRequest,
  deps: FolderScopeDeps,
): Promise<FolderScope | null> {
  const { folderPath } = request;
  let storedRoots: string[];
  try {
    storedRoots = await deps.readStoredRoots();
  } catch (error) {
    console.error("[folder-records] The folder list could not be read:", error);
    return null;
  }
  if (deps.isRootsListProtected()) {
    return null;
  }
  // Another spelling of the removed folder stays in, and then protects all of it.
  const keptFolders = [...new Set([...storedRoots, ...request.keptFolders])].filter((folder) => folder !== folderPath);
  const scope = createFolderScope(folderPath, keptFolders);
  if (keptFolders.length === 0 || !scope.contains(folderPath)) {
    return scope;
  }
  // At the same time, so that all of them together take no longer than one.
  const [realFolderPath, ...realKeptPaths] = await Promise.all(
    [folderPath, ...keptFolders].map((folder) => readRealPath(folder, deps)),
  );
  const foundKeptPaths = realKeptPaths.filter((realPath) => realPath !== null);
  return createFolderScope(folderPath, [...keptFolders, ...foundKeptPaths], realFolderPath);
}
