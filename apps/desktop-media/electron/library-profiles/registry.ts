import fs from "node:fs";
import { keepDamagedFile, writeFileAtomic } from "../lib/atomic-file";
import { hasDatabaseFile } from "./library-files";
import { findUnlistedLibraries } from "./library-recovery";
import { createInitialRegistry, serializeLibraryRegistry, type LibraryRegistry } from "./registry-format";
import {
  getRegistryPaths,
  LibraryRegistryError,
  readLibraryRegistry,
  type LibraryRegistryReadResult,
} from "./registry-read";

type LoadedSource = "none" | "primary" | "backup";
/** What the backup holds after a save: the list before the change, or the changed list. */
type BackupContent = "previous" | "changed";

let registryUpdateChain: Promise<unknown> = Promise.resolve();

/** Runs one update at a time, so that two updates cannot overwrite each other. */
function withRegistryLock<T>(work: () => Promise<T>): Promise<T> {
  const next = registryUpdateChain.then(work, work);
  registryUpdateChain = next.catch(() => undefined);
  return next;
}

function createRegistry(userDataPath: string): LibraryRegistry {
  const now = new Date().toISOString();
  const initial = createInitialRegistry({ now, defaultDatabaseExists: hasDatabaseFile(userDataPath) });
  return { ...initial, libraries: [...initial.libraries, ...findUnlistedLibraries(userDataPath, now)] };
}

function toRegistry(userDataPath: string, read: LibraryRegistryReadResult): LibraryRegistry {
  if (read.status === "failed") {
    throw new LibraryRegistryError(read.reason, read.message);
  }
  return read.status === "loaded" ? read.registry : createRegistry(userDataPath);
}

/**
 * The stored list, or the one that the first change would create. Writes nothing.
 * Throws `LibraryRegistryError` when the list cannot be read.
 */
export function loadLibraryRegistry(userDataPath: string): LibraryRegistry {
  return toRegistry(userDataPath, readLibraryRegistry(userDataPath));
}

async function saveRegistry(
  userDataPath: string,
  text: string,
  source: LoadedSource,
  backupContent: BackupContent,
): Promise<void> {
  const paths = getRegistryPaths(userDataPath);
  if (source === "none") {
    await writeFileAtomic(paths.primary, text);
    try {
      await writeFileAtomic(paths.backup, text);
    } catch (error) {
      // The list is saved, so the change did not fail. The next change writes a backup again.
      console.warn(`[libraries] The backup of the list could not be written: ${paths.backup}`, error);
    }
    return;
  }
  if (source === "backup" && fs.existsSync(paths.primary)) {
    await keepDamagedFile(paths.primary);
  }
  // The backup comes first: when it fails, the change is not saved and can be tried again.
  if (backupContent === "changed") {
    await writeFileAtomic(paths.backup, text);
  } else if (source === "primary") {
    await writeFileAtomic(paths.backup, fs.readFileSync(paths.primary, "utf-8"));
  }
  await writeFileAtomic(paths.primary, text);
}

async function applyRegistryChange(
  userDataPath: string,
  read: LibraryRegistryReadResult,
  change: (registry: LibraryRegistry) => LibraryRegistry,
  backupContent: BackupContent,
): Promise<LibraryRegistry> {
  const current = toRegistry(userDataPath, read);
  const changed = change(current);
  if (changed === current) {
    return current;
  }
  const text = serializeLibraryRegistry(changed);
  await saveRegistry(userDataPath, text, read.status === "loaded" ? read.source : "none", backupContent);
  return changed;
}

/**
 * Creates the list when there is none, with the library folders found on disk. `change` must return a new object to save it, and the
 * same object, not modified, to save nothing. Throws `LibraryRegistryError` when the list cannot be read.
 */
export function updateLibraryRegistry(
  userDataPath: string,
  change: (registry: LibraryRegistry) => LibraryRegistry,
): Promise<LibraryRegistry> {
  return withRegistryLock(async () =>
    applyRegistryChange(userDataPath, readLibraryRegistry(userDataPath), change, "previous"),
  );
}

/**
 * Never creates the list, and never changes a value that is already set. The backup gets the value
 * too, because it protects a missing database from being created again.
 */
export function markLibraryInitialized(userDataPath: string, libraryId: string, now: string): Promise<void> {
  return withRegistryLock(async () => {
    const read = readLibraryRegistry(userDataPath);
    if (read.status === "missing") {
      return;
    }
    const markInitialized = (registry: LibraryRegistry): LibraryRegistry => {
      const library = registry.libraries.find((entry) => entry.id === libraryId);
      if (!library || library.initializedAt !== null) {
        return registry;
      }
      const marked = { ...library, initializedAt: now };
      const libraries = registry.libraries.map((entry) => (entry === library ? marked : entry));
      return { ...registry, libraries };
    };
    await applyRegistryChange(userDataPath, read, markInitialized, "changed");
  });
}
