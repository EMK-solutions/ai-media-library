import type { LibraryNotice } from "../../src/shared/library-profile-ipc";
import { getActiveLibrary, isActiveLibraryRootsProtected, wereActiveLibraryRootsDamaged } from "./active-library";
import { wereSharedSettingsDamaged } from "./shared-settings";

/** What went wrong with the files of the open library, without stopping it from opening. */
export function getLibraryNotices(): LibraryNotice[] {
  const active = getActiveLibrary();
  const notices: LibraryNotice[] = [];
  if (active?.status === "resolved" && active.source === "backup") {
    notices.push("list-from-backup");
  }
  if (wereSharedSettingsDamaged()) {
    notices.push("settings-damaged");
  }
  if (wereActiveLibraryRootsDamaged()) {
    notices.push("folders-damaged");
  }
  if (isActiveLibraryRootsProtected()) {
    notices.push("folders-not-saved");
  }
  return notices;
}
