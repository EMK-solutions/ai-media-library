import type { DesktopApi } from "../../shared/ipc";
import type { LibraryFolderCheckResult } from "../../shared/library-profile-ipc";
import { LIBRARY_TEXT } from "../components/library-profiles/library-text";
import type { DesktopStore } from "../stores/desktop-store";
import { createLibraryUiActions } from "./library-ui-actions";

export interface LibraryFolderDeps {
  store: DesktopStore;
  api: Pick<DesktopApi, "selectLibraryFolder" | "scanFolderMetadata" | "libraryProfiles">;
}

/** Stores where the user is choosing or checking a folder right now. */
const addingFolder = new WeakSet<DesktopStore>();

async function checkFolder({ api }: LibraryFolderDeps, folderPath: string): Promise<LibraryFolderCheckResult> {
  try {
    return await api.libraryProfiles.checkFolder(folderPath);
  } catch {
    return { ok: false, message: LIBRARY_TEXT.noAnswer };
  }
}

/** The deletion was started with the folders it must keep, so a folder added now would not be protected. */
function isDeletingRecords(store: DesktopStore): boolean {
  return store.getState().removeFolderDialog?.busy ?? false;
}

/**
 * Asks for a folder and adds it to the open library, unless another library has it. Ignored while it
 * already runs, and while the records of a folder are deleted.
 */
export async function addLibraryFolder(deps: LibraryFolderDeps): Promise<void> {
  if (addingFolder.has(deps.store) || isDeletingRecords(deps.store)) return;
  addingFolder.add(deps.store);
  try {
    await chooseAndAddFolder(deps);
  } finally {
    addingFolder.delete(deps.store);
  }
}

async function chooseAndAddFolder(deps: LibraryFolderDeps): Promise<void> {
  const { store, api } = deps;
  const picked = await api.selectLibraryFolder();
  if (!picked) return;
  const check = await checkFolder(deps, picked);
  if (!check.ok) {
    createLibraryUiActions({ store, api }).openDialog({ kind: "folder-blocked", message: check.message });
    return;
  }
  // Again, because a deletion can start while the user chooses.
  if (isDeletingRecords(store)) {
    createLibraryUiActions({ store, api }).openDialog({
      kind: "folder-blocked",
      message: LIBRARY_TEXT.blockedByDeletion,
      isForNow: true,
    });
    return;
  }
  store.getState().addLibraryRoot(picked);
  if (store.getState().folderScanningSettings.runFullMetadataScanWhenLibraryRootAdded) {
    void api
      .scanFolderMetadata({ folderPath: picked, recursive: true, scanScope: "full" })
      .catch(() => undefined);
  }
}
