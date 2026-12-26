import { describe, expect, it } from "vitest";
import { createDesktopStore } from "../stores/desktop-store";
import { DEFAULT_FOLDER_SCANNING_SETTINGS } from "../../shared/ipc";
import { setFolderDashboardLayout, setFolderStatusJob } from "./folder-dashboard-actions";

describe("setFolderDashboardLayout", () => {
  it("changes the layout only, and Reset to defaults brings the compact cards back", () => {
    const store = createDesktopStore();
    const before = store.getState().folderScanningSettings;
    expect(before.folderDashboardLayout).toBe("compact");

    setFolderDashboardLayout(store, "classic");
    expect(store.getState().folderScanningSettings).toEqual({ ...before, folderDashboardLayout: "classic" });

    store.getState().resetFolderScanningSettings();
    expect(store.getState().folderScanningSettings.folderDashboardLayout).toBe("compact");
  });
});

describe("setFolderStatusJob", () => {
  it("turns one job on and off and leaves the other settings alone", () => {
    const store = createDesktopStore();
    const before = store.getState().folderScanningSettings;

    setFolderStatusJob(store, "speech", true);
    expect(store.getState().folderScanningSettings).toEqual({
      ...before,
      folderStatusJobs: ["semantic", "face", "photo", "speech"],
    });

    setFolderStatusJob(store, "speech", false);
    expect(store.getState().folderScanningSettings).toEqual(before);
  });

  it("returns to the default with Reset to defaults, which later changes leave alone", () => {
    const store = createDesktopStore();
    setFolderStatusJob(store, "face", false);
    store.getState().resetFolderScanningSettings();
    expect(store.getState().folderScanningSettings.folderStatusJobs).toEqual(["semantic", "face", "photo"]);

    setFolderStatusJob(store, "photo", false);
    expect(DEFAULT_FOLDER_SCANNING_SETTINGS.folderStatusJobs).toEqual(["semantic", "face", "photo"]);
  });
});
