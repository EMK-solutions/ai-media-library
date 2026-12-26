import type { StateCreator } from "zustand";
import type { LibraryProfileSummary, RunningWorkItem } from "../../shared/library-profile-ipc";

export type LibraryListState =
  | { status: "loading" }
  | { status: "ready"; libraries: LibraryProfileSummary[]; canAddLibrary: boolean }
  | { status: "failed"; message: string };

export type LibraryDialogState =
  | { kind: "create" }
  | { kind: "rename" | "remove" | "restore"; library: LibraryProfileSummary }
  | { kind: "switch"; library: LibraryProfileSummary; runningWork: RunningWorkItem[] }
  /** `isForNow`: the folder can be added later, so neither a rule about libraries nor another choice is shown. */
  | { kind: "folder-blocked"; message: string; isForNow?: boolean };

/** State only. The actions of `library-ui-actions.ts` change it. */
export interface LibraryProfilesSlice {
  libraryProfiles: {
    /** "loading" only before the first answer. A refresh keeps the old list. */
    list: LibraryListState;
    dialog: LibraryDialogState | null;
    nameDraft: string;
    /** Shown in the open dialog, else in the Settings card or the startup overlay. */
    error: { message: string; isNameProblem: boolean } | null;
    busy: "saving" | "restarting" | null;
    managementRequested: boolean;
  };
}

export const createLibraryProfilesSlice: StateCreator<
  LibraryProfilesSlice,
  [["zustand/immer", never]]
> = () => ({
  libraryProfiles: {
    list: { status: "loading" },
    dialog: null,
    nameDraft: "",
    error: null,
    busy: null,
    managementRequested: false,
  },
});
