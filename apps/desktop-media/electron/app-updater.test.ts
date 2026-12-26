import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  app: { isPackaged: true },
  autoUpdater: { autoInstallOnAppQuit: true },
}));

vi.mock("electron", () => ({ app: mocks.app, BrowserWindow: {}, ipcMain: {}, shell: {} }));
vi.mock("electron-updater", () => ({ autoUpdater: mocks.autoUpdater }));

import { disableUpdateInstallOnQuit } from "./app-updater";

describe("disableUpdateInstallOnQuit", () => {
  beforeEach(() => {
    mocks.autoUpdater.autoInstallOnAppQuit = true;
  });

  it("keeps a downloaded update from being installed on quit", () => {
    mocks.app.isPackaged = true;
    disableUpdateInstallOnQuit();
    expect(mocks.autoUpdater.autoInstallOnAppQuit).toBe(false);
  });

  it("does not touch the updater when the app is not packaged", () => {
    mocks.app.isPackaged = false;
    disableUpdateInstallOnQuit();
    expect(mocks.autoUpdater.autoInstallOnAppQuit).toBe(true);
  });
});
