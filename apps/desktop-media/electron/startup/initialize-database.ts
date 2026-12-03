import { setDatabaseProvider } from "../face-rotation-check";
import { getDesktopDatabase, initDesktopDatabaseWithProgress } from "../db/client";
import { clearAllInProgressFlags } from "../db/folder-analysis-status";
import { setSemanticIndexDebugLogPath } from "../semantic-index-debug-log";
import type { DatabaseStartupStageListener } from "../../src/shared/database-startup";

/**
 * Opens the database, then publishes `ready` only after callers can use it.
 * Stage events before `ready` are forwarded as the open proceeds.
 */
export async function initializeDesktopDatabaseForLaunch(
  userDataPath: string,
  onStage: DatabaseStartupStageListener,
): Promise<void> {
  await initDesktopDatabaseWithProgress(userDataPath, onStage);
  setSemanticIndexDebugLogPath(userDataPath);
  setDatabaseProvider(() => getDesktopDatabase());
  clearAllInProgressFlags();
  await onStage("ready");
}
