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

/** The style depends only on the path, never on the machine. null for an empty or blank path. */
function normalizePath(target: string): PathKey | null {
  if (target.trim() === "") {
    return null;
  }
  if (target.startsWith("/") && !target.startsWith("//")) {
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
function getProtectionKey(target: string): PathKey | null {
  const key = normalizePath(target);
  return key && { ...key, value: key.value.toLowerCase().toUpperCase().toLowerCase().normalize("NFC") };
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
 */
export function createFolderScope(folderPath: string, keptFolders: readonly string[]): FolderScope {
  const folderKey = getExactKey(folderPath);
  // `\` and `//` name no folder, but as a prefix they would match every server path.
  if (folderKey === null || (folderKey.separator === "\\" && folderKey.value === "")) {
    return { contains: () => false };
  }
  const keptKeys = keptFolders
    // With a separator at the end, `D:` is the whole drive and not its current folder.
    .map((folder) => getProtectionKey(folder.trim() === "" || folder.startsWith("/") ? folder : `${folder}\\`))
    .filter((key) => key !== null);

  return {
    contains(targetPath) {
      const targetKey = getExactKey(targetPath);
      if (targetKey === null || !isSameOrInside(folderKey, targetKey)) {
        return false;
      }
      const protectionKey = getProtectionKey(targetPath);
      return protectionKey !== null && !keptKeys.some((keptKey) => isSameOrInside(keptKey, protectionKey));
    },
  };
}
