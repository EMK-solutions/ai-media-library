/** IPC contract for what a library knows about a folder. Use `window.desktopApi.folderRecords` in the renderer. */
import type { RunningWorkItem } from "./library-profile-ipc";

export const FOLDER_RECORDS_IPC_CHANNELS = {
  count: "folder-records:count",
  forget: "folder-records:forget",
  progress: "folder-records:progress",
} as const;

export interface FolderRecordsRequest {
  folderPath: string;
  /** Folders that stay in the library. Files in them keep their records. */
  keptFolders: string[];
}

export type CountFolderRecordsResult = { ok: true; itemCount: number } | { ok: false; message: string };

export type ForgetFolderRecordsFailureReason =
  | "already-running"
  | "roots-not-saved"
  | "work-not-stopped"
  | "files-busy"
  | "restarting"
  | "incomplete"
  | "failed";

/** `message` is ready to show. */
export type ForgetFolderRecordsResult =
  | { ok: true; itemCount: number }
  | { ok: false; reason: "running-work"; message: string; runningWork: RunningWorkItem[] }
  | {
      ok: false;
      reason: ForgetFolderRecordsFailureReason;
      message: string;
      /** Only when some records are already gone. A second call deletes the rest. */
      deletedCount?: number;
    };

export interface ForgetFolderRecordsProgress {
  deletedCount: number;
  totalCount: number;
}

/** `count` and `forget` answer with a result and never reject. */
export interface FolderRecordsDesktopApi {
  /** The media items that `forget` would delete. 0 when the stored folder list is not known. */
  count: (request: FolderRecordsRequest) => Promise<CountFolderRecordsResult>;
  /** Deletes the records, never a file. The folder stays in the list of the library. */
  forget: (
    request: FolderRecordsRequest,
    options?: { stopRunningWork?: boolean },
  ) => Promise<ForgetFolderRecordsResult>;
  /** Returns a function that stops listening. */
  onProgress: (listener: (progress: ForgetFolderRecordsProgress) => void) => () => void;
}
