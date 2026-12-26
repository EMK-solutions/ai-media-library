import { getLibraryFolderKey } from "./library-files";
import { readOtherLibraryRoots, type LibraryRoot } from "./other-library-roots";
import { findRealPath } from "./real-paths";

export type FolderRelation = "same" | "inside" | "contains";
export interface RootOverlap {
  libraryName: string;
  libraryFolder: string;
  relation: FolderRelation;
}

function isParentKey(parentKey: string, childKey: string): boolean {
  const separator = parentKey.includes("\\") || /^[a-z]:/i.test(parentKey) ? "\\" : "/";
  return childKey.startsWith(parentKey + separator);
}

/** How `folder` lies to `other`. null when they are apart. */
export function compareFolders(folder: string, other: string): FolderRelation | null {
  const folderKey = getLibraryFolderKey(folder);
  const otherKey = getLibraryFolderKey(other);
  if (folderKey === otherKey) {
    return "same";
  }
  if (isParentKey(otherKey, folderKey)) {
    return "inside";
  }
  return isParentKey(folderKey, otherKey) ? "contains" : null;
}

interface FolderSpellings {
  root: LibraryRoot;
  spellings: string[];
}

function findOverlap(spellings: string[], others: FolderSpellings[]): RootOverlap | null {
  for (const { root, spellings: otherSpellings } of others) {
    for (const other of otherSpellings) {
      const relation = spellings.map((spelling) => compareFolders(spelling, other)).find((found) => found !== null);
      if (relation) {
        return { libraryName: root.libraryName, libraryFolder: root.folder, relation };
      }
    }
  }
  return null;
}

/** The folder as given and, when that can be found out in time, its real path behind links and mapped drives. */
async function getSpellings(folder: string, isUrgent: boolean): Promise<string[]> {
  const realPath = await findRealPath(folder, isUrgent);
  return realPath === null || realPath === folder ? [folder] : [folder, realPath];
}

/** One entry per folder, in the same order. Looks up real paths only when the spelling of a folder finds nothing. */
async function findOverlaps(userDataPath: string, folders: string[]): Promise<Array<RootOverlap | null>> {
  const roots = await readOtherLibraryRoots(userDataPath);
  const rootsAsGiven = roots.map((root) => ({ root, spellings: [root.folder] }));
  const overlaps = folders.map((folder) => findOverlap([folder], rootsAsGiven));
  if (roots.length === 0 || overlaps.every((overlap) => overlap !== null)) {
    return overlaps;
  }
  const [folderSpellings, rootSpellings] = await Promise.all([
    Promise.all(folders.map((folder, index) => (overlaps[index] ? [folder] : getSpellings(folder, true)))),
    Promise.all(roots.map(async (root) => ({ root, spellings: await getSpellings(root.folder, false) }))),
  ]);
  return folderSpellings.map((spellings, index) => overlaps[index] ?? findOverlap(spellings, rootSpellings));
}

/** Never throws. null when no other library has the folder. */
export async function findRootOverlap(userDataPath: string, folder: string): Promise<RootOverlap | null> {
  const [overlap] = await findOverlaps(userDataPath, [folder]);
  return overlap ?? null;
}

export function describeRootOverlap({ libraryName, libraryFolder, relation }: RootOverlap): string {
  if (relation === "same") {
    return `This folder is already in the library "${libraryName}".`;
  }
  const verb = relation === "inside" ? "is inside" : "contains";
  return `This folder ${verb} ${libraryFolder}, which belongs to the library "${libraryName}".`;
}

/** Keeps every stored folder. Drops new ones that belong to another library, with a warning. Never throws. */
export async function dropForeignRoots(
  userDataPath: string,
  storedRoots: readonly string[],
  roots: string[],
): Promise<string[]> {
  try {
    const storedKeys = new Set(storedRoots.map(getLibraryFolderKey));
    const newRoots = roots.filter((root) => !storedKeys.has(getLibraryFolderKey(root)));
    if (newRoots.length === 0) {
      return roots;
    }
    const overlaps = await findOverlaps(userDataPath, newRoots);
    const foreignRoots = new Set<string>();
    for (const [index, overlap] of overlaps.entries()) {
      const root = newRoots[index];
      if (overlap !== null && root !== undefined) {
        console.warn(`[libraries] The folder ${root} was not saved. ${describeRootOverlap(overlap)}`);
        foreignRoots.add(root);
      }
    }
    return foreignRoots.size === 0 ? roots : roots.filter((root) => !foreignRoots.has(root));
  } catch (error) {
    console.warn("[libraries] The folders were saved without comparing them with other libraries:", error);
    return roots;
  }
}
