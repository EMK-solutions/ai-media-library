import { ipcMain } from "electron";
import { IPC_CHANNELS } from "../../src/shared/ipc";
import { getDatabaseStartupProgress } from "../startup/database-startup-state";

export function registerDatabaseStartupHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.getDatabaseStartupStatus, () => getDatabaseStartupProgress());
}
