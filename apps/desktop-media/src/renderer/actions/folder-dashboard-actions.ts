import type { FolderDashboardLayout } from "../../shared/folder-dashboard-layout";
import type { DesktopStore } from "../stores/desktop-store";

/** Changes how the folder dashboard looks, also while one is open (persists via settings auto-save). */
export function setFolderDashboardLayout(store: DesktopStore, layout: FolderDashboardLayout): void {
  store.getState().updateFolderScanningSetting("folderDashboardLayout", layout);
}
