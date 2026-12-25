import { describe, expect, it } from "vitest";
import { sanitizeFolderDashboardLayout } from "./folder-dashboard-layout";
import { DEFAULT_FOLDER_SCANNING_SETTINGS } from "./ipc";

describe("sanitizeFolderDashboardLayout", () => {
  it("keeps the two known layouts", () => {
    expect(sanitizeFolderDashboardLayout("compact")).toBe("compact");
    expect(sanitizeFolderDashboardLayout("classic")).toBe("classic");
  });

  it("falls back to the compact cards", () => {
    for (const value of [undefined, null, "", "Classic", 1, {}]) {
      expect(sanitizeFolderDashboardLayout(value)).toBe("compact");
    }
    expect(DEFAULT_FOLDER_SCANNING_SETTINGS.folderDashboardLayout).toBe("compact");
  });
});
