import type { FolderRecordsRequest } from "../../src/shared/folder-records-ipc";
import { findSharedParts, listWithParents, type IdentifiedFolder } from "../lib/folder-identity";
import { createFolderScope, type FolderScope } from "../lib/folder-scope";

export interface FolderScopeDeps {
  /** Rejects when the list cannot be read. */
  readStoredRoots: () => Promise<string[]>;
  /** True when the stored list is not known. Asked after the read, because the read finds it out. */
  isRootsListProtected: () => boolean;
  /** The folder behind links and mapped drives. `null` when it cannot be found in a short time. Never rejects. */
  findRealPath: (folder: string) => Promise<string | null>;
  /**
   * What identifies each of `paths`, which are `folder` and the folders above it. `null` for each one that
   * is not known in a short time. Never rejects.
   */
  findFolderIds: (folder: string, paths: readonly string[]) => Promise<Array<string | null>>;
}

interface FolderPlace {
  realPath: string | null;
  /** The folder itself and then each one above it. */
  chain: IdentifiedFolder[];
}

/**
 * The last real path and identity of each folder. A drive can answer when the files are counted and be
 * too slow when they are deleted. Then more would be deleted than the dialog said.
 */
const lastRealPaths = new Map<string, string>();
const lastFolderIds = new Map<string, string>();

/** The new answer, or else the last one. */
function answerOrLast(last: Map<string, string>, folder: string, answer: string | null): string | null {
  if (answer !== null) last.set(folder, answer);
  return answer ?? last.get(folder) ?? null;
}

/** Without a real path, the identities are read from the path as given. */
async function readPlace(folder: string, deps: FolderScopeDeps): Promise<FolderPlace> {
  const realPath = answerOrLast(lastRealPaths, folder, await deps.findRealPath(folder));
  const paths = listWithParents(realPath ?? folder);
  const ids = await deps.findFolderIds(folder, paths);
  const chain = paths.map((path, index) => ({ path, id: answerOrLast(lastFolderIds, path, ids[index] ?? null) }));
  return { realPath, chain };
}

/**
 * The files whose records go with the folder. null when the other folders of the library are not known:
 * then nobody can say which files they cover. A folder that does not answer is compared by its text only,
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
  const [removed, ...kept] = await Promise.all(
    [folderPath, ...keptFolders].map((folder) => readPlace(folder, deps)),
  );
  const keptPaths = kept.flatMap(({ realPath, chain }) => [
    ...(realPath === null ? [] : [realPath]),
    // A network folder with two names also has two real paths. Only its identity is the same.
    ...findSharedParts(folderPath, removed.chain, chain),
  ]);
  return createFolderScope(folderPath, [...keptFolders, ...keptPaths], removed.realPath);
}
