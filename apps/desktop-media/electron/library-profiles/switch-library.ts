import path from "node:path";
import type {
  LibraryProfileFailure,
  RestartResult,
  RunningWorkItem,
  SwitchLibraryResult,
} from "../../src/shared/library-profile-ipc";
import type { LibraryProfile } from "../../src/shared/library-profiles";
import { closeUserFileWrites, reopenUserFileWrites } from "../lib/user-file-writes";
import { getActiveLibrary, getActiveLibraryOpenState } from "./active-library";
import { findLibraryProblem } from "./library-checks";
import {
  libraryFailure,
  LibraryOperationError,
  toLibraryFailure,
  unknownLibraryFailure,
} from "./library-failures";
import { DATABASE_FILE_NAME, hasDatabaseFile, resolveLibraryDataDir } from "./library-files";
import { getOpenLibraryId } from "./library-operations";
import { loadLibraryRegistry, updateLibraryRegistry } from "./registry";
import type { LibraryRegistry } from "./registry-format";
import { findLibrary } from "./registry-rules";

const STOP_WORK_TIMEOUT_MS = 10_000;
/** ExifTool stops a write itself after 30 s and tries once more. */
const FILE_WRITES_TIMEOUT_MS = 90_000;

export interface SwitchLibraryDeps {
  listRunningWork: () => RunningWorkItem[];
  stopRunningWork: (timeoutMs: number) => Promise<boolean>;
  /** Must not reject. */
  restartApp: () => Promise<void>;
}

/** True from the start of a switch until it is refused. Stays true when the app restarts. */
let isRestarting = false;

const RESTARTING: LibraryProfileFailure = libraryFailure("restarting", "The app is already restarting.");
const ALREADY_OPEN: LibraryProfileFailure = libraryFailure("already-open", "This library is already open.");

function findDatabaseProblem(userDataPath: string, library: LibraryProfile): string | null {
  if (library.initializedAt === null) {
    return null;
  }
  const dataDir = resolveLibraryDataDir(userDataPath, library.dataDir);
  const dbPath = path.join(dataDir, DATABASE_FILE_NAME);
  try {
    return hasDatabaseFile(dataDir)
      ? null
      : `The database file of this library is missing or empty: ${dbPath}.`;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? String(error);
    return `The database file of this library could not be checked: ${dbPath} (${code}).`;
  }
}

/** Finds a problem before the restart, so that the user stays in a working library. Throws to refuse. */
function requireSwitchTarget(userDataPath: string, registry: LibraryRegistry, libraryId: string): void {
  const library = findLibrary(registry, libraryId);
  if (library.removedAt !== null) {
    throw new LibraryOperationError(unknownLibraryFailure());
  }
  if (library.id === getOpenLibraryId()) {
    throw new LibraryOperationError(ALREADY_OPEN);
  }
  const problem =
    findLibraryProblem(userDataPath, { ...registry, activeLibraryId: library.id }) ??
    findDatabaseProblem(userDataPath, library);
  if (problem !== null) {
    throw new LibraryOperationError(libraryFailure("cannot-open", problem));
  }
}

async function prepareSwitch(
  userDataPath: string,
  libraryId: string,
  options: { stopRunningWork: boolean },
  deps: SwitchLibraryDeps,
): Promise<SwitchLibraryResult> {
  requireSwitchTarget(userDataPath, loadLibraryRegistry(userDataPath), libraryId);

  const runningWork = deps.listRunningWork();
  if (runningWork.length > 0 && !options.stopRunningWork) {
    const message = "Switching stops the work that is running.";
    return { ok: false, reason: "running-work", message, runningWork };
  }
  // Also without listed work, because automatic scans are not listed. A job that hangs loses only
  // its current item, so the result does not matter.
  await deps.stopRunningWork(STOP_WORK_TIMEOUT_MS);
  if (!(await closeUserFileWrites(FILE_WRITES_TIMEOUT_MS))) {
    return libraryFailure(
      "files-busy",
      "A photo or video file is still being written. Try again in a moment.",
    );
  }

  await updateLibraryRegistry(userDataPath, (registry) => {
    // Again, because another app instance may have changed the list.
    requireSwitchTarget(userDataPath, registry, libraryId);
    return registry.activeLibraryId === libraryId ? registry : { ...registry, activeLibraryId: libraryId };
  });
  return { ok: true };
}

/** Never rejects. After `ok: true` the app exits and opens the library at the next start. */
export async function switchLibrary(
  userDataPath: string,
  libraryId: string,
  options: { stopRunningWork: boolean },
  deps: SwitchLibraryDeps,
): Promise<SwitchLibraryResult> {
  if (isRestarting) {
    return RESTARTING;
  }
  isRestarting = true;
  let result: SwitchLibraryResult;
  try {
    result = await prepareSwitch(userDataPath, libraryId, options, deps);
  } catch (error) {
    result = toLibraryFailure(error);
  }
  if (result.ok) {
    void deps.restartApp();
  } else {
    reopenUserFileWrites();
    isRestarting = false;
  }
  return result;
}

/** Restarts to open the same library again. Reads no list, so it also works when the list is damaged. */
export function reopenLibrary(deps: Pick<SwitchLibraryDeps, "restartApp">): RestartResult {
  if (isRestarting) {
    return RESTARTING;
  }
  if (getActiveLibrary()?.status !== "failed" && getActiveLibraryOpenState() !== "failed") {
    return ALREADY_OPEN;
  }
  isRestarting = true;
  void deps.restartApp();
  return { ok: true };
}

export function __resetSwitchLibraryForTesting(): void {
  isRestarting = false;
  reopenUserFileWrites();
}
