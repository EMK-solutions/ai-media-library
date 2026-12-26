import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  app: { isPackaged: true },
  autoUpdater: { autoInstallOnAppQuit: true, quitAndInstall: vi.fn() },
  handlers: new Map<string, () => unknown>(),
}));

vi.mock("electron", () => ({
  app: mocks.app,
  BrowserWindow: {},
  ipcMain: { handle: (channel: string, handler: () => unknown) => mocks.handlers.set(channel, handler) },
  shell: {},
}));
vi.mock("electron-updater", () => ({ autoUpdater: mocks.autoUpdater }));

import { IPC_CHANNELS } from "../src/shared/ipc";
import { disableUpdateInstallOnQuit, registerAppUpdaterIpc } from "./app-updater";

describe("restart to install an update", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("never hands a database reset to the new version", () => {
    mocks.app.isPackaged = true;
    vi.stubEnv("EMK_DESKTOP_RESET_DB", "1");
    let valueAtRestart: string | undefined = "not called";
    mocks.autoUpdater.quitAndInstall.mockImplementation(() => {
      valueAtRestart = process.env.EMK_DESKTOP_RESET_DB;
    });
    registerAppUpdaterIpc();
    mocks.handlers.get(IPC_CHANNELS.quitAndInstallUpdate)?.();
    expect(valueAtRestart).toBeUndefined();
  });
});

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
