import { getLibraryFolderKey, isUsableLibraryFolder, resolveLibraryDataDir } from "./library-files";
import type { LibraryRegistry } from "./registry-format";

/** Two libraries in one folder would write to the same database. */
function findSharedFolderProblem(userDataPath: string, registry: LibraryRegistry): string | null {
  const names = new Map<string, string>();
  for (const { name, dataDir } of registry.libraries) {
    const folder = resolveLibraryDataDir(userDataPath, dataDir);
    const key = getLibraryFolderKey(folder);
    const otherName = names.get(key);
    if (otherName !== undefined) {
      return `The libraries "${otherName}" and "${name}" use the same folder: ${folder}. Nothing was changed.`;
    }
    names.set(key, name);
  }
  return null;
}

function findUnusableFolderProblem(userDataPath: string, registry: LibraryRegistry): string | null {
  const active = registry.libraries.find((library) => library.id === registry.activeLibraryId);
  if (!active || active.dataDir === ".") {
    return null;
  }
  const folder = resolveLibraryDataDir(userDataPath, active.dataDir);
  return isUsableLibraryFolder(folder, process.platform)
    ? null
    : `The folder of the library "${active.name}" cannot be used on this computer: ${folder}. Nothing was changed.`;
}

/** Why the active library of this list must not be opened, ready to show. `null` when it may. */
export function findLibraryProblem(userDataPath: string, registry: LibraryRegistry): string | null {
  return (
    findSharedFolderProblem(userDataPath, registry) ?? findUnusableFolderProblem(userDataPath, registry)
  );
}
