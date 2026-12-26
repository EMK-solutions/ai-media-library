import type { FolderDashboardLayout } from "../../shared/folder-dashboard-layout";
import { withFolderStatusJob, type FolderStatusJobId } from "../../shared/folder-status";
import type { DesktopStore } from "../stores/desktop-store";

/** Changes how the folder dashboard looks, also while one is open (persists via settings auto-save). */
export function setFolderDashboardLayout(store: DesktopStore, layout: FolderDashboardLayout): void {
  store.getState().updateFolderScanningSetting("folderDashboardLayout", layout);
}

/** Chooses whether a job counts for the status of folders (persists via settings auto-save, which also refreshes the tree). */
export function setFolderStatusJob(store: DesktopStore, job: FolderStatusJobId, counts: boolean): void {
  const { folderScanningSettings, updateFolderScanningSetting } = store.getState();
  updateFolderScanningSetting(
    "folderStatusJobs",
    withFolderStatusJob(folderScanningSettings.folderStatusJobs, job, counts),
  );
}
