import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  isPackaged: true,
  disableUpdateInstallOnQuit: vi.fn(),
  releaseAllPowerSave: vi.fn(),
  endExifTool: vi.fn(async (): Promise<void> => undefined),
  flushStorageData: vi.fn(),
  waitForSettingsWrites: vi.fn(async (): Promise<void> => undefined),
  relaunch: vi.fn(),
  exit: vi.fn(),
}));

vi.mock("electron", () => ({
  app: {
    get isPackaged(): boolean {
      return calls.isPackaged;
    },
    relaunch: calls.relaunch,
    exit: calls.exit,
  },
  session: { defaultSession: { flushStorageData: calls.flushStorageData } },
}));
vi.mock("../app-updater", () => ({ disableUpdateInstallOnQuit: calls.disableUpdateInstallOnQuit }));
vi.mock("../ipc/power-save-manager", () => ({ releaseAllPowerSave: calls.releaseAllPowerSave }));
vi.mock("../lib/exiftool-runtime", () => ({ exiftool: { end: calls.endExifTool } }));
vi.mock("../storage", () => ({ waitForSettingsWrites: calls.waitForSettingsWrites }));

import { resolveAppDir, resolveRestartMode, restartApp, type RestartMode } from "./restart-app";

const EXEC_PATH = "/tmp/.mount_app/app";
const ARGV = [EXEC_PATH, "--verbose", "--no-sandbox"];
const APP_IMAGE = { APPIMAGE: "/home/me/App.AppImage", APPDIR: "/tmp/.mount_app" };
const BOTH_VARIABLES = { EMK_E2E_QUIT_WITHOUT_RESTART: "1", EMK_DEV_RESTART_EXIT_CODE: "75" };
const RELAUNCH: RestartMode = { kind: "relaunch" };

function modeOf(input: Partial<Parameters<typeof resolveRestartMode>[0]>): RestartMode {
  return resolveRestartMode({
    isPackaged: false,
    platform: "linux",
    env: {},
    argv: ARGV,
    execPath: EXEC_PATH,
    ...input,
  });
}

describe("resolveRestartMode", () => {
  it("starts the AppImage file again and keeps extra arguments", () => {
    expect(modeOf({ isPackaged: true, env: APP_IMAGE })).toEqual({
      kind: "relaunch",
      options: { execPath: "/home/me/App.AppImage", args: ["--verbose", "--no-sandbox"] },
    });
    expect(modeOf({ isPackaged: true, env: APP_IMAGE, platform: "win32" })).toEqual(RELAUNCH);
  });

  it.each(["/opt/AI Media Library/app", "/tmp/.mount_app2/app", "/tmp/app"])(
    "ignores the AppImage variables of another app when it runs from %s",
    (execPath) => {
      expect(modeOf({ isPackaged: true, env: APP_IMAGE, execPath })).toEqual(RELAUNCH);
    },
  );

  it("needs both AppImage variables", () => {
    expect(modeOf({ isPackaged: true, env: { APPIMAGE: APP_IMAGE.APPIMAGE } })).toEqual(RELAUNCH);
    expect(modeOf({ isPackaged: true, env: { APPDIR: APP_IMAGE.APPDIR } })).toEqual(RELAUNCH);
  });

  it.each(["win32", "linux"] as const)("relaunches a packaged app on %s, whatever is set", (platform) => {
    expect(modeOf({ isPackaged: true, platform })).toEqual(RELAUNCH);
    expect(modeOf({ isPackaged: true, platform, env: BOTH_VARIABLES })).toEqual(RELAUNCH);
  });

  it("only exits in E2E tests, before the dev exit code counts", () => {
    expect(modeOf({ env: BOTH_VARIABLES })).toEqual({ kind: "exit", code: 0 });
  });

  it.each(["1", "75", "255"])("exits with the dev exit code %s", (code) => {
    expect(modeOf({ env: { EMK_DEV_RESTART_EXIT_CODE: code } })).toEqual({ kind: "exit", code: Number(code) });
  });

  it.each(["", "0", "abc", "300", "-1", "7.5"])("ignores the exit code %j", (code) => {
    expect(modeOf({ env: { EMK_DEV_RESTART_EXIT_CODE: code } })).toEqual(RELAUNCH);
  });

  it("relaunches after pnpm start", () => {
    expect(modeOf({ env: { EMK_E2E_QUIT_WITHOUT_RESTART: "0" } })).toEqual(RELAUNCH);
  });
});

describe("resolveAppDir", () => {
  it("follows a link in the mount path", () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "emk-appdir-")));
    try {
      const mount = path.join(root, "real", ".mount_app");
      fs.mkdirSync(mount, { recursive: true });
      // A junction needs no special rights on Windows. Other systems ignore the type.
      fs.symlinkSync(path.join(root, "real"), path.join(root, "link"), "junction");
      expect(resolveAppDir(path.join(root, "link", ".mount_app"))).toBe(mount);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("keeps a path that cannot be resolved", () => {
    expect(resolveAppDir("/no/such/mount")).toBe("/no/such/mount");
    expect(resolveAppDir(undefined)).toBeUndefined();
  });
});

describe("restartApp", () => {
  const cleanupSteps = [
    calls.disableUpdateInstallOnQuit,
    calls.releaseAllPowerSave,
    calls.endExifTool,
    calls.flushStorageData,
    calls.waitForSettingsWrites,
  ];

  beforeEach(() => {
    calls.isPackaged = true;
    vi.stubEnv("APPIMAGE", undefined);
    vi.stubEnv("APPDIR", undefined);
    vi.stubEnv("EMK_DESKTOP_RESET_DB", undefined);
    vi.stubEnv("EMK_E2E_QUIT_WITHOUT_RESTART", undefined);
    vi.stubEnv("EMK_DEV_RESTART_EXIT_CODE", undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  it("cleans up in order, then relaunches and exits", async () => {
    await restartApp();

    const order = [...cleanupSteps, calls.relaunch, calls.exit].map((step) => {
      expect(step).toHaveBeenCalledOnce();
      return step.mock.invocationCallOrder[0];
    });
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(calls.exit).toHaveBeenCalledWith(0);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("exits with the dev exit code and does not relaunch", async () => {
    calls.isPackaged = false;
    vi.stubEnv("EMK_DEV_RESTART_EXIT_CODE", "75");

    await restartApp();

    expect(calls.relaunch).not.toHaveBeenCalled();
    expect(calls.exit.mock.calls).toEqual([[75]]);
  });

  it.each([
    ["relaunch", undefined],
    ["exit", "75"],
  ])("never hands a database reset to the next start (%s)", async (_mode, exitCode) => {
    calls.isPackaged = false;
    vi.stubEnv("EMK_DEV_RESTART_EXIT_CODE", exitCode);
    vi.stubEnv("EMK_DESKTOP_RESET_DB", "1");
    const seen: boolean[] = [];
    const steps = [...cleanupSteps, exitCode === undefined ? calls.relaunch : calls.exit];
    for (const step of steps) {
      step.mockImplementationOnce(async (): Promise<void> => {
        seen.push("EMK_DESKTOP_RESET_DB" in process.env);
      });
    }

    await restartApp();

    expect(seen).toEqual(steps.map(() => false));
  });

  it.each([0, 1, 2, 3, 4, 5])("still exits once when step %i throws", async (index) => {
    const steps = [...cleanupSteps, calls.relaunch];
    steps[index].mockImplementationOnce(() => {
      throw new Error("broken");
    });

    await restartApp();

    for (const step of steps) expect(step).toHaveBeenCalledOnce();
    expect(calls.exit.mock.calls).toEqual([[0]]);
    expect(console.error).toHaveBeenCalledOnce();
  });

  it.each([
    ["ExifTool", calls.endExifTool],
    ["the settings", calls.waitForSettingsWrites],
  ])("exits after 5 s when %s never ends", async (_name, step) => {
    vi.useFakeTimers();
    step.mockReturnValueOnce(new Promise<void>(() => undefined));

    const restart = restartApp();
    await vi.advanceTimersByTimeAsync(4_999);
    expect(calls.exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await restart;

    expect(calls.exit).toHaveBeenCalledOnce();
  });
});
