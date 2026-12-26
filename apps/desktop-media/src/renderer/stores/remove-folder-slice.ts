import type { StateCreator } from "zustand";
import type { ForgetFolderRecordsProgress } from "../../shared/folder-records-ipc";
import type { RunningWorkItem } from "../../shared/library-profile-ipc";

export interface RemoveFolderDialogState {
  folderPath: string;
  itemCount: number;
  /** Off when the dialog opens. */
  deleteRecords: boolean;
  /** Filled when the deletion was refused because of running work. */
  runningWork: RunningWorkItem[];
  busy: boolean;
  progress: ForgetFolderRecordsProgress | null;
  error: string | null;
}

/** State only. The actions of `remove-folder-actions.ts` change it. */
export interface RemoveFolderSlice {
  removeFolderDialog: RemoveFolderDialogState | null;
}

export const createRemoveFolderSlice: StateCreator<RemoveFolderSlice, [["zustand/immer", never]]> = () => ({
  removeFolderDialog: null,
});
