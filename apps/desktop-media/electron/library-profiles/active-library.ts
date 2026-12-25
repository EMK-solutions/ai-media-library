import type { LibraryProfile } from "../../src/shared/library-profiles";
import { LIBRARY_REGISTRY_FILE_NAME, resolveLibraryDataDir } from "./library-files";
import { readLibraryRegistry, type LibraryRegistryFailureReason } from "./registry";
import { createInitialRegistry } from "./registry-format";

export interface ActiveLibrary {
  status: "resolved";
  userDataPath: string;
  profile: LibraryProfile;
  /** Resolved data folder. Equals userDataPath for the default library. */
  dataDir: string;
  /** False when there is no libraries.json. */
  listed: boolean;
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

function readActiveLibrary(userDataPath: string): ActiveLibraryState {
  const read = readLibraryRegistry(userDataPath);
  if (read.status === "failed") {
    return { status: "failed", userDataPath, reason: read.reason, message: read.message };
  }
  const listed = read.status === "loaded";
  // Without a list, the default library exists only in memory. Nothing is written.
  const registry = listed
    ? read.registry
    : createInitialRegistry({ now: new Date().toISOString(), defaultDatabaseExists: false });
  const profile = registry.libraries.find((library) => library.id === registry.activeLibraryId);
  if (!profile) {
    throw new Error(`unknown active library "${registry.activeLibraryId}"`);
  }
  const dataDir = resolveLibraryDataDir(userDataPath, profile.dataDir);
  return { status: "resolved", userDataPath, profile, dataDir, listed };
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

export function __resetActiveLibraryForTesting(): void {
  activeLibrary = null;
  openState = "pending";
}
