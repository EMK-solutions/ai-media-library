import type { FolderRecordsRequest, ForgetFolderRecordsResult } from "../../shared/folder-records-ipc";
import type { DesktopApi } from "../../shared/ipc";
import { LIBRARY_TEXT } from "../components/library-profiles/library-text";
import { clearForgottenFolderState, clearSearchResults, removeLibraryRootFromStore } from "../lib/remove-library-root";
import type { DesktopStore } from "../stores/desktop-store";
import type { RemoveFolderDialogState } from "../stores/remove-folder-slice";
import { answerOf } from "./library-ui-requests";

export interface RemoveFolderActions {
  /** Asks first when the app has records of the folder. Without records it removes the folder at once. */
  requestRemoveFolder: (folderPath: string) => Promise<void>;
  setDeleteRecords: (deleteRecords: boolean) => void;
  closeRemoveFolderDialog: () => void;
  /** With the choice on, the folder leaves the library only after its records were deleted. */
  confirmRemoveFolder: () => Promise<void>;
}

/** Stores where the records of a folder are being counted right now. */
const countingRecords = new WeakSet<DesktopStore>();

export function createRemoveFolderActions(deps: {
  store: DesktopStore;
  api: Pick<DesktopApi, "folderRecords">;
}): RemoveFolderActions {
  const { store, api } = deps;

  const updateDialog = (change: (dialog: RemoveFolderDialogState) => void): void =>
    store.setState((state) => {
      if (state.removeFolderDialog) change(state.removeFolderDialog);
    });

  const closeDialog = (): void =>
    store.setState((state) => {
      state.removeFolderDialog = null;
    });

  const requestFor = (folderPath: string): FolderRecordsRequest => ({
    folderPath,
    keptFolders: store.getState().libraryRoots.filter((root) => root !== folderPath),
  });

  /** `null` when the count is not known. */
  async function countRecords(folderPath: string): Promise<number | null> {
    const result = await answerOf(() => api.folderRecords.count(requestFor(folderPath)));
    if (result?.ok) return result.itemCount;
    if (result) console.error("[folder-records] The records could not be counted:", result.message);
    return null;
  }

  async function requestRemoveFolder(folderPath: string): Promise<void> {
    if (store.getState().removeFolderDialog !== null || countingRecords.has(store)) return;
    countingRecords.add(store);
    try {
      const itemCount = (await countRecords(folderPath)) ?? 0;
      if (itemCount === 0) {
        removeLibraryRootFromStore(store, folderPath);
        return;
      }
      // Opened while the files were counted. It lies above this question, which would take its focus.
      if (store.getState().libraryProfiles.dialog !== null) return;
      store.setState((state) => {
        state.removeFolderDialog = {
          folderPath,
          itemCount,
          deleteRecords: false,
          runningWork: [],
          busy: false,
          progress: null,
          error: null,
        };
      });
    } finally {
      countingRecords.delete(store);
    }
  }

  /** `null` when the main process did not answer. */
  async function forgetRecords(dialog: RemoveFolderDialogState): Promise<ForgetFolderRecordsResult | null> {
    const stopListening = api.folderRecords.onProgress((progress) =>
      updateDialog((state) => {
        state.progress = progress;
      }),
    );
    try {
      const options = dialog.runningWork.length > 0 ? { stopRunningWork: true } : undefined;
      return await answerOf(() => api.folderRecords.forget(requestFor(dialog.folderPath), options));
    } finally {
      stopListening();
    }
  }

  async function confirmRemoveFolder(): Promise<void> {
    const dialog = store.getState().removeFolderDialog;
    if (dialog === null || dialog.busy) return;
    if (!dialog.deleteRecords) {
      removeLibraryRootFromStore(store, dialog.folderPath);
      closeDialog();
      return;
    }
    updateDialog((state) => {
      state.busy = true;
      state.progress = null;
      state.error = null;
    });
    const result = await forgetRecords(dialog);
    if (result?.ok) {
      removeLibraryRootFromStore(store, dialog.folderPath);
      clearForgottenFolderState(store, dialog.folderPath);
      closeDialog();
      return;
    }
    const isPartlyDeleted = result !== null && "deletedCount" in result && result.deletedCount !== undefined;
    if (isPartlyDeleted) clearSearchResults(store);
    const itemsLeft = isPartlyDeleted ? await countRecords(dialog.folderPath) : null;
    updateDialog((state) => {
      state.busy = false;
      if (itemsLeft !== null) state.itemCount = itemsLeft;
      if (result?.reason === "running-work") state.runningWork = result.runningWork;
      else state.error = result?.message ?? LIBRARY_TEXT.noAnswer;
    });
  }

  return {
    requestRemoveFolder,
    setDeleteRecords: (deleteRecords) =>
      updateDialog((state) => {
        if (state.busy) return;
        state.deleteRecords = deleteRecords;
        state.runningWork = [];
        state.error = null;
      }),
    closeRemoveFolderDialog: () => {
      if (store.getState().removeFolderDialog?.busy) return;
      closeDialog();
    },
    confirmRemoveFolder,
  };
}
