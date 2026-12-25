import fs from "node:fs";
import path from "node:path";
import { writeFileAtomic } from "../lib/atomic-file";
import { hasDatabaseFile, LIBRARY_REGISTRY_FILE_NAME } from "./library-files";
import {
  createInitialRegistry,
  parseLibraryRegistry,
  serializeLibraryRegistry,
  type LibraryRegistry,
  type ParsedLibraryRegistry,
} from "./registry-format";

export type LibraryRegistryFailureReason = "damaged" | "unreadable" | "newer-version";
type Failure = { status: "failed"; reason: LibraryRegistryFailureReason; message: string };
export type LibraryRegistryReadResult =
  | { status: "missing" }
  | { status: "loaded"; registry: LibraryRegistry; source: "primary" | "backup" }
  | Failure;
type FileReadResult =
  | { status: "missing" }
  | Exclude<ParsedLibraryRegistry, { status: "newer-version" }>
  | Failure;

export class LibraryRegistryError extends Error {
  constructor(readonly reason: LibraryRegistryFailureReason, message: string) {
    super(message);
    this.name = "LibraryRegistryError";
  }
}

function getRegistryPaths(userDataPath: string): { primary: string; backup: string } {
  const primary = path.join(userDataPath, LIBRARY_REGISTRY_FILE_NAME);
  return { primary, backup: `${primary}.bak` };
}

function readRegistryFile(filePath: string): FileReadResult {
  let text: string;
  try {
    text = fs.readFileSync(filePath, "utf-8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? "unknown error";
    if (code === "ENOENT") {
      return { status: "missing" };
    }
    const message = `The list of libraries could not be read: ${filePath} (${code}).`;
    return { status: "failed", reason: "unreadable", message };
  }
  const parsed = parseLibraryRegistry(text);
  if (parsed.status === "newer-version") {
    const message = `The list of libraries was written by a newer version of the app: ${filePath}. Update the app to open it.`;
    return { status: "failed", reason: "newer-version", message };
  }
  return parsed;
}

/** Synchronous, because the active library must be known before the window exists. */
export function readLibraryRegistry(userDataPath: string): LibraryRegistryReadResult {
  const paths = getRegistryPaths(userDataPath);
  const primary = readRegistryFile(paths.primary);
  if (primary.status === "ok") {
    return { status: "loaded", registry: primary.registry, source: "primary" };
  }
  // The backup is only for a damaged or missing list. In other cases the primary may be a
  // good, newer list, and a later save of the older backup would overwrite it.
  if (primary.status === "failed") {
    return primary;
  }
  const backup = readRegistryFile(paths.backup);
  if (backup.status === "ok") {
    console.warn(`[libraries] ${paths.primary} is ${primary.status}. Using ${paths.backup}.`);
    return { status: "loaded", registry: backup.registry, source: "backup" };
  }
  if (backup.status === "failed") {
    return backup;
  }
  if (primary.status === "missing" && backup.status === "missing") {
    return primary;
  }
  const message = `The list of libraries is damaged and has no usable backup: ${paths.primary}. Nothing was changed.`;
  return { status: "failed", reason: "damaged", message };
}

let registryUpdateChain: Promise<unknown> = Promise.resolve();

/** Runs one update at a time, so that two updates cannot overwrite each other. */
function withRegistryLock<T>(work: () => Promise<T>): Promise<T> {
  const next = registryUpdateChain.then(work, work);
  registryUpdateChain = next.catch(() => undefined);
  return next;
}

async function applyRegistryChange(
  userDataPath: string,
  read: LibraryRegistryReadResult,
  change: (registry: LibraryRegistry) => LibraryRegistry,
): Promise<LibraryRegistry> {
  if (read.status === "failed") {
    throw new LibraryRegistryError(read.reason, read.message);
  }
  const current =
    read.status === "loaded"
      ? read.registry
      : createInitialRegistry({
          now: new Date().toISOString(),
          defaultDatabaseExists: hasDatabaseFile(userDataPath),
        });
  const changed = change(current);
  if (changed === current) {
    return current;
  }
  const text = serializeLibraryRegistry(changed);
  const paths = getRegistryPaths(userDataPath);
  if (read.status === "loaded" && read.source === "primary") {
    await writeFileAtomic(paths.backup, fs.readFileSync(paths.primary, "utf-8"));
  }
  await writeFileAtomic(paths.primary, text);
  return changed;
}

/**
 * Creates the list when there is none. `change` must return a new object to save it, and the
 * same object, not modified, to save nothing. Throws `LibraryRegistryError` when the list cannot be read.
 */
export function updateLibraryRegistry(
  userDataPath: string,
  change: (registry: LibraryRegistry) => LibraryRegistry,
): Promise<LibraryRegistry> {
  return withRegistryLock(async () =>
    applyRegistryChange(userDataPath, readLibraryRegistry(userDataPath), change),
  );
}

/** Never creates the list, and never changes a value that is already set. */
export function markLibraryInitialized(userDataPath: string, libraryId: string, now: string): Promise<void> {
  return withRegistryLock(async () => {
    const read = readLibraryRegistry(userDataPath);
    if (read.status === "missing") {
      return;
    }
    await applyRegistryChange(userDataPath, read, (registry) => {
      const library = registry.libraries.find((entry) => entry.id === libraryId);
      if (!library || library.initializedAt !== null) {
        return registry;
      }
      const marked = { ...library, initializedAt: now };
      const libraries = registry.libraries.map((entry) => (entry === library ? marked : entry));
      return { ...registry, libraries };
    });
  });
}
