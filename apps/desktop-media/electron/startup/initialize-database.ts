import { setDatabaseProvider } from "../face-rotation-check";
import { getDesktopDatabase, initDesktopDatabaseWithProgress } from "../db/client";
import { clearAllInProgressFlags } from "../db/folder-analysis-status";
import {
  getActiveLibrary,
  getActiveLibraryDataDir,
  setActiveLibraryOpenState,
  type ActiveLibrary,
} from "../library-profiles/active-library";
import { markLibraryInitialized } from "../library-profiles/registry";
import { setSemanticIndexDebugLogPath } from "../semantic-index-debug-log";
import type { DatabaseStartupStageListener } from "../../src/shared/database-startup";

/** Remembers that the library has a database, so that a missing file is an error from now on. */
async function recordFirstOpen(library: ActiveLibrary | null): Promise<void> {
  if (!library?.listed || library.profile.initializedAt !== null) {
    return;
  }
  try {
    await markLibraryInitialized(library.userDataPath, library.profile.id, new Date().toISOString());
  } catch (error) {
    // The database works. The next start tries again.
    console.warn(`[libraries] could not mark library "${library.profile.id}" as initialized:`, error);
  }
}

/**
 * Opens the active library's database, then publishes `ready` only after callers can use it.
 * Stage events before `ready` are forwarded as the open proceeds.
 */
export async function initializeDesktopDatabaseForLaunch(
  userDataPath: string,
  onStage: DatabaseStartupStageListener,
): Promise<void> {
  const library = getActiveLibrary();
  if (library?.status === "failed") {
    throw new Error(library.message);
  }
  try {
    await initDesktopDatabaseWithProgress(getActiveLibraryDataDir(userDataPath), onStage, {
      mustExist: library !== null && library.profile.initializedAt !== null,
    });
    setSemanticIndexDebugLogPath(userDataPath);
    setDatabaseProvider(() => getDesktopDatabase());
    clearAllInProgressFlags();
    setActiveLibraryOpenState("open");
    await recordFirstOpen(library);
    await onStage("ready");
  } catch (error) {
    setActiveLibraryOpenState("failed");
    throw error;
  }
}
