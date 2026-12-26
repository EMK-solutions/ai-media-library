import type { LibraryProfileSummary } from "../../shared/library-profile-ipc";
import type { DesktopStore } from "../stores/desktop-store";
import type { LibraryDialogState } from "../stores/library-profiles-slice";
import * as profiles from "./library-profile-actions";
import { answerOf, createLibraryRequests } from "./library-ui-requests";

export interface LibraryUiActions {
  loadLibraries: () => Promise<void>;
  openDialog: (dialog: LibraryDialogState) => void;
  closeDialog: () => void;
  setNameDraft: (name: string) => void;
  /** Runs the open dialog. Creating a library also opens it, which restarts the app. */
  confirmDialog: () => Promise<void>;
  /** Restores at once. A taken name opens the restore dialog. */
  restoreLibrary: (library: LibraryProfileSummary) => Promise<void>;
  /** Restarts into the library without asking, and stops running work. */
  openLibraryNow: (libraryId: string) => Promise<void>;
  /** Restarts to open the same library again. */
  retryOpen: () => Promise<void>;
  requestManagement: () => void;
  clearManagementRequest: () => void;
}

export function createLibraryUiActions(deps: {
  store: DesktopStore;
  api: profiles.LibraryProfilesApi;
}): LibraryUiActions {
  const { store, api } = deps;
  const { current, update, begin, loadLibraries, fail, save, restart } = createLibraryRequests(store, api);

  function openDialog(dialog: LibraryDialogState): void {
    if (current().busy !== null) return;
    update((state) => {
      state.dialog = dialog;
      state.error = null;
      if (dialog.kind === "create") state.nameDraft = "";
      if (dialog.kind === "rename" || dialog.kind === "restore") state.nameDraft = dialog.library.name;
    });
  }

  function closeDialog(): void {
    if (current().busy !== null) return;
    // Without a dialog the error would move to the Settings card.
    update((state) => {
      state.dialog = null;
      state.error = null;
    });
  }

  async function createAndOpen(name: string): Promise<void> {
    begin("saving");
    const result = await answerOf(() => profiles.createLibrary(api, name));
    if (!result?.ok) return fail(result);
    await loadLibraries();
    // `busy` stays set, so that nothing else can start before the switch.
    update((state) => {
      state.dialog = { kind: "switch", library: result.library, runningWork: [] };
    });
    await restart(() => profiles.switchLibrary(api, result.library.id));
  }

  async function confirmDialog(): Promise<void> {
    const { dialog, busy, nameDraft } = current();
    if (busy !== null || dialog === null) return;
    switch (dialog.kind) {
      case "create":
        return createAndOpen(nameDraft);
      case "rename":
        return save(() => profiles.renameLibrary(api, dialog.library.id, nameDraft));
      case "remove":
        return save(() => profiles.removeLibrary(api, dialog.library.id));
      case "restore":
        return save(() => profiles.restoreLibrary(api, dialog.library.id, nameDraft));
      case "switch": {
        const options = dialog.runningWork.length > 0 ? { stopRunningWork: true } : undefined;
        return restart(() => profiles.switchLibrary(api, dialog.library.id, options));
      }
      case "folder-blocked":
        return closeDialog();
    }
  }

  async function restoreLibrary(library: LibraryProfileSummary): Promise<void> {
    if (current().busy !== null) return;
    await save(
      () => profiles.restoreLibrary(api, library.id),
      (failure) => {
        if (failure.reason !== "invalid-name") return;
        update((state) => {
          state.dialog = { kind: "restore", library };
          state.nameDraft = library.name;
        });
      },
    );
  }

  return {
    loadLibraries,
    openDialog,
    closeDialog,
    setNameDraft: (name) =>
      update((state) => {
        state.nameDraft = name;
        if (state.error?.isNameProblem) state.error = null;
      }),
    confirmDialog,
    restoreLibrary,
    openLibraryNow: async (libraryId) => {
      if (current().busy !== null) return;
      await restart(() => profiles.switchLibrary(api, libraryId, { stopRunningWork: true }));
    },
    retryOpen: async () => {
      if (current().busy !== null) return;
      await restart(() => profiles.reopenLibrary(api));
    },
    requestManagement: () =>
      update((state) => {
        state.managementRequested = true;
      }),
    clearManagementRequest: () =>
      update((state) => {
        state.managementRequested = false;
      }),
  };
}
