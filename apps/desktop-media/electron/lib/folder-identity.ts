import path from "node:path";
import { isPosixPath } from "./folder-scope";

export interface IdentifiedFolder {
  path: string;
  /** Two paths with the same one lead to the same folder. `null` when it is not known. */
  id: string | null;
}

/** The folder and then each one above it, up to the drive, the network share (`\\server\share`) or `/`. */
export function listWithParents(folder: string): string[] {
  if (folder.trim() === "") return [];
  const style = isPosixPath(folder) ? path.posix : path.win32;
  // With a separator at the end, `D:` is the whole drive and not its current folder.
  let current = style.resolve(folder + style.sep);
  const folders = [current];
  for (;;) {
    const parent = style.dirname(current);
    if (parent === current) return folders;
    folders.push(parent);
    current = parent;
  }
}

/**
 * The parts of the removed folder that a kept folder leads to, as paths in `folderPath`. Both lists come
 * from `listWithParents`. An unknown identity equals nothing, and a wrong match only keeps more records.
 */
export function findSharedParts(
  folderPath: string,
  removedChain: readonly IdentifiedFolder[],
  keptChain: readonly IdentifiedFolder[],
): string[] {
  const [removed] = removedChain;
  const [kept] = keptChain;
  if (removed === undefined || kept === undefined) return [];
  // The kept folder is the removed one or lies above it.
  if (removedChain.some((folder) => isSame(folder, kept))) return [folderPath];
  const separator = isPosixPath(folderPath) ? "/" : "\\";
  return keptChain
    .filter((folder) => isSame(folder, removed))
    .map((folder) => folderPath + separator + kept.path.slice(folder.path.length));
}

function isSame(a: IdentifiedFolder, b: IdentifiedFolder): boolean {
  return a.id !== null && a.id === b.id;
}
