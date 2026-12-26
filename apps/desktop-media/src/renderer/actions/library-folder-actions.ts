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

/** Asks for a folder and adds it to the open library, unless another library has it. Ignored while it already runs. */
export async function addLibraryFolder(deps: LibraryFolderDeps): Promise<void> {
  if (addingFolder.has(deps.store)) return;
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
  store.getState().addLibraryRoot(picked);
  if (store.getState().folderScanningSettings.runFullMetadataScanWhenLibraryRootAdded) {
    void api
      .scanFolderMetadata({ folderPath: picked, recursive: true, scanScope: "full" })
      .catch(() => undefined);
  }
}
