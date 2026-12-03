import { BrowserWindow } from "electron";
import {
  databaseStartupStageLabel,
  type DatabaseStartupProgressEvent,
} from "../../src/shared/database-startup";
import { IPC_CHANNELS } from "../../src/shared/ipc";

let current: DatabaseStartupProgressEvent = {
  stage: "opening",
  label: databaseStartupStageLabel("opening"),
};

export function getDatabaseStartupProgress(): DatabaseStartupProgressEvent {
  return current;
}

export function emitDatabaseStartupProgress(event: DatabaseStartupProgressEvent): void {
  current = event;
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue;
    try {
      win.webContents.send(IPC_CHANNELS.databaseStartupProgress, event);
    } catch {
      // Frame may be disposed after sleep/lock; safe to ignore.
    }
  }
}
