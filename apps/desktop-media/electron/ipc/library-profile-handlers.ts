import { app, ipcMain } from "electron";
import { LIBRARY_PROFILE_IPC_CHANNELS, type LibraryFolderCheckResult } from "../../src/shared/library-profile-ipc";
import { getLibraryNotices } from "../library-profiles/library-notices";
import {
  createLibrary,
  getOpenLibraryId,
  listLibraries,
  removeLibrary,
  renameLibrary,
  restoreLibrary,
} from "../library-profiles/library-operations";
import { restartApp } from "../library-profiles/restart-app";
import { describeRootOverlap, findRootOverlap } from "../library-profiles/root-overlap";
import { listRunningWork, stopRunningWork } from "../library-profiles/running-work";
import { reopenLibrary, switchLibrary } from "../library-profiles/switch-library";

/** An empty string is never a valid name or ID, so a wrong type gives a normal failure. */
function toText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Only the value `true` stops running work. */
function wantsToStopWork(options: unknown): boolean {
  return (
    typeof options === "object" &&
    options !== null &&
    "stopRunningWork" in options &&
    options.stopRunningWork === true
  );
}

async function checkFolder(userDataPath: string, folderPath: unknown): Promise<LibraryFolderCheckResult> {
  const overlap = typeof folderPath === "string" ? await findRootOverlap(userDataPath, folderPath) : null;
  return overlap === null ? { ok: true } : { ok: false, message: describeRootOverlap(overlap) };
}

/** Registered before the database opens. The handlers also work when it fails to open. */
export function registerLibraryProfileHandlers(): void {
  const userDataPath = (): string => app.getPath("userData");

  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.list, () => listLibraries(userDataPath()));
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.getOpenLibraryId, () => getOpenLibraryId());
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.create, (_event, name: unknown) =>
    createLibrary(userDataPath(), toText(name)),
  );
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.rename, (_event, libraryId: unknown, name: unknown) =>
    renameLibrary(userDataPath(), toText(libraryId), toText(name)),
  );
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.remove, (_event, libraryId: unknown) =>
    removeLibrary(userDataPath(), toText(libraryId)),
  );
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.restore, (_event, libraryId: unknown, name: unknown) =>
    restoreLibrary(userDataPath(), toText(libraryId), name === undefined ? undefined : toText(name)),
  );
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.switchTo, (_event, libraryId: unknown, options: unknown) =>
    switchLibrary(
      userDataPath(),
      toText(libraryId),
      { stopRunningWork: wantsToStopWork(options) },
      { listRunningWork, stopRunningWork, restartApp },
    ),
  );
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.reopen, () => reopenLibrary({ restartApp }));
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.getNotices, () => getLibraryNotices());
  ipcMain.handle(LIBRARY_PROFILE_IPC_CHANNELS.checkFolder, (_event, folderPath: unknown) =>
    checkFolder(userDataPath(), folderPath),
  );
}
