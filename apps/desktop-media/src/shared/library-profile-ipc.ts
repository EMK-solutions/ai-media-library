/** IPC contract for the list of libraries. Use `window.desktopApi.libraryProfiles` in the renderer. */
import type { LibraryNameProblem } from "./library-profiles";

export const LIBRARY_PROFILE_IPC_CHANNELS = {
  list: "library-profiles:list",
  getOpenLibraryId: "library-profiles:get-open-library-id",
  create: "library-profiles:create",
  rename: "library-profiles:rename",
  remove: "library-profiles:remove",
  restore: "library-profiles:restore",
  switchTo: "library-profiles:switch-to",
  reopen: "library-profiles:reopen",
  getNotices: "library-profiles:get-notices",
  checkFolder: "library-profiles:check-folder",
} as const;

export interface LibraryProfileSummary {
  id: string;
  name: string;
  /** Full path of the data folder. */
  folderPath: string;
  createdAt: string;
  removedAt: string | null;
  isDefault: boolean;
  /** The library of this run, also when its database failed to open. */
  isOpen: boolean;
}

export type LibraryProfileFailureReason =
  | "list-unavailable"
  | "save-failed"
  | "unknown-library"
  | "invalid-name"
  | "limit-reached"
  | "default-library"
  | "library-in-use"
  | "already-open"
  | "cannot-open"
  | "files-busy"
  | "restarting";

export interface LibraryProfileFailure {
  ok: false;
  reason: LibraryProfileFailureReason;
  /** Ready to show. */
  message: string;
  /** Only for "invalid-name". */
  nameProblem?: LibraryNameProblem;
}

export interface RunningWorkItem {
  id: string;
  kind: "job" | "tv-broadcast";
  label: string;
  state: "running" | "queued";
}

export type LibraryProfileListResult =
  | { ok: true; libraries: LibraryProfileSummary[]; canAddLibrary: boolean }
  | LibraryProfileFailure;
export type LibraryProfileResult = { ok: true; library: LibraryProfileSummary } | LibraryProfileFailure;
export type RestartResult = { ok: true } | LibraryProfileFailure;
export type SwitchLibraryResult =
  | RestartResult
  | { ok: false; reason: "running-work"; message: string; runningWork: RunningWorkItem[] };

/** Something about the settings or the open library that the window keeps telling the user. */
export type LibraryNotice = "list-from-backup" | "settings-damaged" | "folders-damaged" | "folders-not-saved";

/** `message` is ready to show. */
export type LibraryFolderCheckResult = { ok: true } | { ok: false; message: string };

/** Every method answers with a result and never rejects. */
export interface LibraryProfilesDesktopApi {
  /** Includes removed libraries. */
  list: () => Promise<LibraryProfileListResult>;
  /** null when the open library could not be determined. Reads no file. */
  getOpenLibraryId: () => Promise<string | null>;
  create: (name: string) => Promise<LibraryProfileResult>;
  rename: (libraryId: string, name: string) => Promise<LibraryProfileResult>;
  /** Hides the library. Its files stay. */
  remove: (libraryId: string) => Promise<LibraryProfileResult>;
  /** Pass a name when the old one is taken by now. */
  restore: (libraryId: string, name?: string) => Promise<LibraryProfileResult>;
  /** The app exits shortly after `ok: true`. */
  switchTo: (libraryId: string, options?: { stopRunningWork?: boolean }) => Promise<SwitchLibraryResult>;
  /** "Try again": restarts to open the same library. Only when it failed to open. */
  reopen: () => Promise<RestartResult>;
  /** Reads no file. "folders-not-saved" can start later, during a read or a save of the settings. */
  getNotices: () => Promise<LibraryNotice[]>;
  /** Call it before adding a folder. Refuses one that is in, inside or above a folder of another library. */
  checkFolder: (folderPath: string) => Promise<LibraryFolderCheckResult>;
}
