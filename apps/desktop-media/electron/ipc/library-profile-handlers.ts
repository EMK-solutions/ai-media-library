import { app, ipcMain } from "electron";
import { LIBRARY_PROFILE_IPC_CHANNELS } from "../../src/shared/library-profile-ipc";
import {
  createLibrary,
  getOpenLibraryId,
  listLibraries,
  removeLibrary,
  renameLibrary,
  restoreLibrary,
} from "../library-profiles/library-operations";

/** An empty string is never a valid name or ID, so a wrong type gives a normal failure. */
function toText(value: unknown): string {
  return typeof value === "string" ? value : "";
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
}
