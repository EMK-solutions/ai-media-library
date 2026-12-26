import fs from "node:fs/promises";
import { getLibraryFolderKey } from "./library-files";
import { readOtherLibraryRoots } from "./other-library-roots";

/** A server that is off can take much longer to answer. */
const REAL_PATH_TIMEOUT_MS = 2000;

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

/** The folder as given and, when that can be found out in time, its real path behind links and mapped drives. */
async function getSpellings(folder: string): Promise<string[]> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), REAL_PATH_TIMEOUT_MS);
  });
  const realPath = await Promise.race([fs.realpath(folder).catch(() => null), timeout]);
  clearTimeout(timer);
  return realPath === null || realPath === folder ? [folder] : [folder, realPath];
}

/** One entry per folder, in the same order. */
async function findOverlaps(userDataPath: string, folders: string[]): Promise<Array<RootOverlap | null>> {
  const roots = await readOtherLibraryRoots(userDataPath);
  if (roots.length === 0) {
    return folders.map(() => null);
  }
  const [folderSpellings, rootSpellings] = await Promise.all([
    Promise.all(folders.map(getSpellings)),
    Promise.all(roots.map((root) => getSpellings(root.folder))),
  ]);
  return folderSpellings.map((spellings) => {
    for (const [index, root] of roots.entries()) {
      for (const other of rootSpellings[index] ?? []) {
        const relation = spellings.map((spelling) => compareFolders(spelling, other)).find((found) => found !== null);
        if (relation) {
          return { libraryName: root.libraryName, libraryFolder: root.folder, relation };
        }
      }
    }
    return null;
  });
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
