import { app, ipcMain, type WebContents } from "electron";
import {
  FOLDER_RECORDS_IPC_CHANNELS,
  type FolderRecordsRequest,
  type ForgetFolderRecordsProgress,
} from "../../src/shared/folder-records-ipc";
import { countFolder, forgetFolder, type ForgetFolderDeps } from "../folder-records/forget-folder";
import { countFailure, forgetFailure } from "../folder-records/forget-folder-failures";
import { isActiveLibraryRootsProtected, wereActiveLibraryRootsDamaged } from "../library-profiles/active-library";
import { findFolderIds, findRealPath } from "../library-profiles/real-paths";
import { listRunningWork, stopRunningJobs } from "../library-profiles/running-work";
import { readStoredLibraryRoots } from "../storage";

const deps: ForgetFolderDeps = {
  readStoredRoots: () => readStoredLibraryRoots(app.getPath("userData")),
  // After a damaged list, the stored one holds only folders that were added again. So the lost folders
  // are not known until the app restarts, also when the list was saved meanwhile.
  isRootsListProtected: () => isActiveLibraryRootsProtected() || wereActiveLibraryRootsDamaged(),
  findRealPath: (folder) => findRealPath(folder, true),
  findFolderIds: (folder, paths) => findFolderIds(folder, paths, true),
  listRunningWork,
  stopRunningJobs,
};

/** null when a type is wrong. A kept folder that is not a text could be one that must be kept. */
function toRequest(value: unknown): FolderRecordsRequest | null {
  if (typeof value !== "object" || value === null) return null;
  const { folderPath, keptFolders } = value as { folderPath?: unknown; keptFolders?: unknown };
  if (typeof folderPath !== "string" || !Array.isArray(keptFolders)) return null;
  return keptFolders.every((folder): folder is string => typeof folder === "string")
    ? { folderPath, keptFolders }
    : null;
}

function sendProgress(sender: WebContents, progress: ForgetFolderRecordsProgress): void {
  try {
    if (!sender.isDestroyed()) sender.send(FOLDER_RECORDS_IPC_CHANNELS.progress, progress);
  } catch (error) {
    // A window that goes away must not stop the deletion.
    console.warn("[folder-records] The progress could not be sent:", error);
  }
}

export function registerFolderRecordsHandlers(): void {
  ipcMain.handle(FOLDER_RECORDS_IPC_CHANNELS.count, (_event, value: unknown) => {
    const request = toRequest(value);
    return request === null ? countFailure() : countFolder(request, deps);
  });
  ipcMain.handle(FOLDER_RECORDS_IPC_CHANNELS.forget, (event, value: unknown, options: unknown) => {
    const request = toRequest(value);
    if (request === null) return forgetFailure("failed");
    // Only the value `true` stops running work.
    const stopRunningWork = (options as { stopRunningWork?: unknown } | null | undefined)?.stopRunningWork === true;
    return forgetFolder(request, { stopRunningWork }, deps, (progress) => sendProgress(event.sender, progress));
  });
}
