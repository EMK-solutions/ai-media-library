import type { DesktopApi } from "../../shared/ipc";
import type {
  LibraryProfileListResult,
  LibraryProfileResult,
  RestartResult,
  SwitchLibraryResult,
} from "../../shared/library-profile-ipc";

export type LibraryProfilesApi = Pick<DesktopApi, "libraryProfiles">;

export async function listLibraries(api: LibraryProfilesApi): Promise<LibraryProfileListResult> {
  return api.libraryProfiles.list();
}

export async function createLibrary(api: LibraryProfilesApi, name: string): Promise<LibraryProfileResult> {
  return api.libraryProfiles.create(name);
}

export async function renameLibrary(
  api: LibraryProfilesApi,
  libraryId: string,
  name: string,
): Promise<LibraryProfileResult> {
  return api.libraryProfiles.rename(libraryId, name);
}

/** Hides the library. Its files stay. */
export async function removeLibrary(api: LibraryProfilesApi, libraryId: string): Promise<LibraryProfileResult> {
  return api.libraryProfiles.remove(libraryId);
}

/** Pass a name when the old one is taken by now. */
export async function restoreLibrary(
  api: LibraryProfilesApi,
  libraryId: string,
  name?: string,
): Promise<LibraryProfileResult> {
  return api.libraryProfiles.restore(libraryId, name);
}

/** The app exits shortly after `ok: true`. */
export async function switchLibrary(
  api: LibraryProfilesApi,
  libraryId: string,
  options?: { stopRunningWork?: boolean },
): Promise<SwitchLibraryResult> {
  return api.libraryProfiles.switchTo(libraryId, options);
}

/** Restarts to try the same library again. The app exits shortly after `ok: true`. */
export async function reopenLibrary(api: LibraryProfilesApi): Promise<RestartResult> {
  return api.libraryProfiles.reopen();
}
