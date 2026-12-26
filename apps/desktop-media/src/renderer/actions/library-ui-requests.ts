/** How the actions of `library-ui-actions.ts` call the main process: busy, failures and the list. */
import type {
  LibraryProfileFailure,
  LibraryProfileResult,
  SwitchLibraryResult,
} from "../../shared/library-profile-ipc";
import { LIBRARY_TEXT } from "../components/library-profiles/library-text";
import type { DesktopStore } from "../stores/desktop-store";
import type { LibraryProfilesSlice } from "../stores/library-profiles-slice";
import * as profiles from "./library-profile-actions";

type LibraryUiState = LibraryProfilesSlice["libraryProfiles"];

export interface LibraryRequests {
  current: () => LibraryUiState;
  update: (change: (state: LibraryUiState) => void) => void;
  begin: (busy: "saving" | "restarting") => void;
  loadLibraries: () => Promise<void>;
  /** `null` stands for a rejected call. */
  fail: (failure: LibraryProfileFailure | { message: string; reason?: never } | null) => Promise<void>;
  /** For rename, remove and restore. Loads the list and closes the dialog. */
  save: (
    call: () => Promise<LibraryProfileResult>,
    onRefused?: (failure: LibraryProfileFailure) => void,
  ) => Promise<void>;
  /** For switch and reopen. After `ok: true` the app exits, so `busy` stays. */
  restart: (call: () => Promise<SwitchLibraryResult>) => Promise<void>;
}

/** `null` when the call was rejected. */
export async function answerOf<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch (error) {
    console.error("[libraries] The app did not answer:", error);
    return null;
  }
}

export function createLibraryRequests(store: DesktopStore, api: profiles.LibraryProfilesApi): LibraryRequests {
  const current = (): LibraryUiState => store.getState().libraryProfiles;
  const update = (change: (state: LibraryUiState) => void): void =>
    store.setState((state) => change(state.libraryProfiles));

  const begin = (busy: "saving" | "restarting"): void =>
    update((state) => {
      state.busy = busy;
      state.error = null;
    });

  async function loadLibraries(): Promise<void> {
    const result = await answerOf(() => profiles.listLibraries(api));
    update((state) => {
      state.list = result?.ok
        ? { status: "ready", libraries: result.libraries, canAddLibrary: result.canAddLibrary }
        : { status: "failed", message: result?.message ?? LIBRARY_TEXT.noAnswer };
    });
  }

  async function fail(
    failure: LibraryProfileFailure | { message: string; reason?: never } | null,
  ): Promise<void> {
    update((state) => {
      state.error = {
        message: failure?.message ?? LIBRARY_TEXT.noAnswer,
        isNameProblem: failure?.reason === "invalid-name",
      };
      state.busy = null;
    });
    await loadLibraries();
  }

  async function save(
    call: () => Promise<LibraryProfileResult>,
    onRefused?: (failure: LibraryProfileFailure) => void,
  ): Promise<void> {
    begin("saving");
    const result = await answerOf(call);
    if (!result?.ok) {
      if (result) onRefused?.(result);
      return fail(result);
    }
    await loadLibraries();
    update((state) => {
      state.busy = null;
      state.dialog = null;
    });
  }

  async function restart(call: () => Promise<SwitchLibraryResult>): Promise<void> {
    begin("restarting");
    const result = await answerOf(call);
    if (result?.ok) return;
    if (result?.reason !== "running-work") return fail(result);
    if (current().dialog?.kind !== "switch") return fail({ message: result.message });
    update((state) => {
      if (state.dialog?.kind === "switch") state.dialog.runningWork = result.runningWork;
      state.busy = null;
    });
  }

  return { current, update, begin, loadLibraries, fail, save, restart };
}
