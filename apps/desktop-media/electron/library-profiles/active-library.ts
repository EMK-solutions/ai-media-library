import type { LibraryProfile } from "../../src/shared/library-profiles";
import { findLibraryProblem } from "./library-checks";
import { LIBRARY_REGISTRY_FILE_NAME, resolveLibraryDataDir } from "./library-files";
import { warnAboutUnlistedLibraries } from "./library-recovery";
import { createInitialRegistry } from "./registry-format";
import { readLibraryRegistry, type LibraryRegistryFailureReason } from "./registry-read";

export interface ActiveLibrary {
  status: "resolved";
  userDataPath: string;
  profile: LibraryProfile;
  /** Resolved data folder. Equals userDataPath for the default library. */
  dataDir: string;
  /** False when there is no libraries.json. */
  listed: boolean;
  /** The file the list came from. "backup" means that libraries.json is damaged or missing. */
  source: "none" | "primary" | "backup";
}

export interface ActiveLibraryFailure {
  status: "failed";
  userDataPath: string;
  reason: LibraryRegistryFailureReason;
  message: string;
}

export type ActiveLibraryState = ActiveLibrary | ActiveLibraryFailure;
export type LibraryOpenState = "pending" | "open" | "failed";

let activeLibrary: ActiveLibraryState | null = null;
let openState: LibraryOpenState = "pending";
let rootsProtected = false;
let rootsDamaged = false;

function readActiveLibrary(userDataPath: string): ActiveLibraryState {
  const read = readLibraryRegistry(userDataPath);
  if (read.status === "failed") {
    return { status: "failed", userDataPath, reason: read.reason, message: read.message };
  }
  const listed = read.status === "loaded";
  const now = new Date().toISOString();
  if (!listed) {
    warnAboutUnlistedLibraries(userDataPath, now);
  }
  // Without a list, the default library exists only in memory. Nothing is written.
  const registry = listed
    ? read.registry
    : createInitialRegistry({ now, defaultDatabaseExists: false });
  const profile = registry.libraries.find((library) => library.id === registry.activeLibraryId);
  if (!profile) {
    throw new Error(`unknown active library "${registry.activeLibraryId}"`);
  }
  const problem = findLibraryProblem(userDataPath, registry);
  if (problem !== null) {
    return { status: "failed", userDataPath, reason: "damaged", message: problem };
  }
  const dataDir = resolveLibraryDataDir(userDataPath, profile.dataDir);
  const source = listed ? read.source : "none";
  return { status: "resolved", userDataPath, profile, dataDir, listed, source };
}

/**
 * Never throws: a failure is kept, so that the startup overlay can show it.
 * A success is final until the app restarts. After a failure, the next call tries again.
 */
export function resolveActiveLibrary(userDataPath: string): ActiveLibraryState {
  if (activeLibrary?.status === "resolved") {
    return activeLibrary;
  }
  let state: ActiveLibraryState;
  try {
    state = readActiveLibrary(userDataPath);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const message = `The list of libraries could not be read: ${LIBRARY_REGISTRY_FILE_NAME} in ${userDataPath} (${detail}).`;
    state = { status: "failed", userDataPath, reason: "unreadable", message };
  }
  if (state.status === "failed") {
    console.error(`[libraries] ${state.message}`);
  }
  activeLibrary = state;
  return state;
}

/** `null` until resolved. `null` means the default library everywhere. */
export function getActiveLibrary(): ActiveLibraryState | null {
  return activeLibrary;
}

/** The folder for files that belong to one library. Throws when the active library is unknown. */
export function getActiveLibraryDataDir(userDataPath: string): string {
  if (activeLibrary === null) {
    return userDataPath;
  }
  if (activeLibrary.status === "failed") {
    throw new Error(activeLibrary.message);
  }
  return activeLibrary.dataDir;
}

export function setActiveLibraryOpenState(state: LibraryOpenState): void {
  openState = state;
}

export function getActiveLibraryOpenState(): LibraryOpenState {
  return openState;
}

/** From now until the app restarts, a save leaves the stored folder list of the library alone. */
export function protectActiveLibraryRoots(): void {
  rootsProtected = true;
}

export function isActiveLibraryRootsProtected(): boolean {
  return rootsProtected;
}

/** The library opened without folders, because its folder list is damaged. Stays until the app restarts. */
export function markActiveLibraryRootsDamaged(): void {
  rootsDamaged = true;
}

export function wereActiveLibraryRootsDamaged(): boolean {
  return rootsDamaged;
}

export function __resetActiveLibraryForTesting(): void {
  activeLibrary = null;
  openState = "pending";
  rootsProtected = false;
  rootsDamaged = false;
}
