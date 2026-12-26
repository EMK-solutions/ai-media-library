interface RootName {
  /** Without a separator at the end. */
  fullPath: string;
  /** The last folder. `null` for a drive, `/` and the root of a network share. */
  name: string | null;
  parent: string;
}

/** By hand, because the window has no `path` module and one list can hold Windows and POSIX paths. */
function readRootName(root: string): RootName {
  const isWindows = root.includes("\\") || /^[a-z]:/i.test(root);
  const separators = isWindows ? /[\\/]+/ : /\/+/;
  const fullPath = root.replace(isWindows ? /[\\/]+$/ : /\/+$/, "") || root;
  const parts = fullPath.split(separators).filter((part) => part !== "");
  const isShare = isWindows && /^[\\/]{2}/.test(root);
  // `D:`, `\\server\share`, and nothing for `/`.
  const rootParts = isShare ? 2 : isWindows && /^[a-z]:/i.test(root) ? 1 : 0;
  if (parts.length <= rootParts) return { fullPath, name: null, parent: "" };
  return { fullPath, name: parts[parts.length - 1], parent: parts[parts.length - 2] ?? "/" };
}

/** The last folder of a path, or the path itself for a drive, a share or `/`. */
export function folderDisplayName(path: string): string {
  const { name, fullPath } = readRootName(path);
  return name ?? fullPath;
}

function countByKey(keys: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

/**
 * Short names of the library folders for the tree: the last folder, with its parent in brackets when two
 * are the same, and the full path when that is the same too.
 */
export function libraryRootLabels(roots: readonly string[]): Map<string, string> {
  const names = roots.map(readRootName);
  const shortKey = ({ name, fullPath }: RootName): string => (name ?? fullPath).toLowerCase();
  const longKey = (entry: RootName): string => `${shortKey(entry)}/${entry.parent.toLowerCase()}`;
  const shortCounts = countByKey(names.map(shortKey));
  const longCounts = countByKey(names.map(longKey));

  return new Map(
    names.map((entry, index) => {
      const { name, parent, fullPath } = entry;
      let label = name ?? fullPath;
      if (name !== null && (shortCounts.get(shortKey(entry)) ?? 0) > 1) {
        label = (longCounts.get(longKey(entry)) ?? 0) > 1 ? fullPath : `${name} (${parent})`;
      }
      return [roots[index], label] as const;
    }),
  );
}
