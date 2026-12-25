import { describe, expect, it } from "vitest";
import { createDesktopStore } from "../stores/desktop-store";
import { setFolderDashboardLayout } from "./folder-dashboard-actions";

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
