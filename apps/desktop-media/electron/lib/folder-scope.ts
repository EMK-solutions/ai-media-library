import path from "node:path";

export interface FolderScope {
  /** True for the folder itself and everything in it, unless a kept folder covers the path. */
  contains(targetPath: string): boolean;
}

interface PathKey {
  separator: "\\" | "/";
  /** Normalized, without a separator at the end. `D:\` gives `D:` and `/` gives an empty text. */
  value: string;
}

/** The style depends only on the path, never on the machine. */
export function isPosixPath(target: string): boolean {
  return target.startsWith("/") && !target.startsWith("//");
}

/** null for an empty or blank path. */
function normalizePath(target: string): PathKey | null {
  if (target.trim() === "") {
    return null;
  }
  if (isPosixPath(target)) {
    return { separator: "/", value: path.posix.normalize(target).replace(/\/+$/, "") };
  }
  return { separator: "\\", value: path.win32.normalize(target).replace(/\\+$/, "") };
}

/** Decides what is deleted: only letter case on Windows is ignored. */
function getExactKey(target: string): PathKey | null {
  const key = normalizePath(target);
  return key?.separator === "\\" ? { ...key, value: key.value.toLowerCase() } : key;
}

/**
 * Decides what is kept, so it treats more spellings as equal: letter case on every system and both
 * Unicode forms of accented letters. Upper case in between joins letters such as the two small sigmas.
 */
function toProtectionKey(key: PathKey): PathKey {
  return { ...key, value: key.value.toLowerCase().toUpperCase().toLowerCase().normalize("NFC") };
}

/** With a separator at the end, `D:` is the whole drive and not its current folder. */
function normalizeFolder(folder: string): PathKey | null {
  return normalizePath(folder.trim() === "" || folder.startsWith("/") ? folder : `${folder}\\`);
}

function isSameOrInside(folder: PathKey, target: PathKey): boolean {
  return (
    folder.separator === target.separator &&
    (target.value === folder.value || target.value.startsWith(folder.value + folder.separator))
  );
}

/**
 * The paths whose records go when `folderPath` leaves the library. Records are deleted by this
 * answer, so every doubt must give false.
 *
 * One file can have two paths, through links and mapped drives. So `keptFolders` also holds the real
 * paths of the kept folders and the parts found by `findSharedParts`, and `realFolderPath` is the real path
 * of the removed folder, when it is known. A path is then also kept when its real path is in a kept folder.
 */
export function createFolderScope(
  folderPath: string,
  keptFolders: readonly string[],
  realFolderPath: string | null = null,
): FolderScope {
  const folderKey = getExactKey(folderPath);
  // `\` and `//` name no folder, but as a prefix they would match every server path.
  if (folderKey === null || (folderKey.separator === "\\" && folderKey.value === "")) {
    return { contains: () => false };
  }
  const keptKeys = keptFolders
    .map(normalizeFolder)
    .filter((key) => key !== null)
    .map(toProtectionKey);
  const isKept = (target: PathKey): boolean => {
    const key = toProtectionKey(target);
    return keptKeys.some((keptKey) => isSameOrInside(keptKey, key));
  };
  const realFolder = realFolderPath === null ? null : normalizeFolder(realFolderPath);

  return {
    contains(targetPath) {
      const targetKey = getExactKey(targetPath);
      if (targetKey === null || !isSameOrInside(folderKey, targetKey) || isKept(targetKey)) {
        return false;
      }
      const rest = targetKey.value.slice(folderKey.value.length);
      return realFolder === null || !isKept({ ...realFolder, value: realFolder.value + rest });
    },
  };
}
