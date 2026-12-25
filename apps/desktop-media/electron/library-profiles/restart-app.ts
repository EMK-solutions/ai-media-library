import { app, session } from "electron";
import { disableUpdateInstallOnQuit } from "../app-updater";
import { releaseAllPowerSave } from "../ipc/power-save-manager";
import { exiftool } from "../lib/exiftool-runtime";
import { waitForSettingsWrites } from "../storage";

const CLEANUP_TIMEOUT_MS = 5_000;

export type RestartMode =
  | { kind: "relaunch"; options?: { execPath: string; args: string[] } }
  | { kind: "exit"; code: number };

/** The exit code that makes `scripts/dev.mjs` start Electron again. */
function parseRestartExitCode(value: string | undefined): number | null {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const code = Number(value);
  return code >= 1 && code <= 255 ? code : null;
}

/** A packaged app ignores the two EMK variables, so they cannot act in production. */
export function resolveRestartMode(input: {
  isPackaged: boolean;
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  argv: readonly string[];
}): RestartMode {
  const { isPackaged, platform, env, argv } = input;
  if (isPackaged) {
    // The running binary is in a mount that disappears with the app, so start the AppImage file.
    return platform === "linux" && env.APPIMAGE
      ? { kind: "relaunch", options: { execPath: env.APPIMAGE, args: argv.slice(1) } }
      : { kind: "relaunch" };
  }
  if (env.EMK_E2E_QUIT_WITHOUT_RESTART === "1") {
    return { kind: "exit", code: 0 };
  }
  const code = parseRestartExitCode(env.EMK_DEV_RESTART_EXIT_CODE);
  return code === null ? { kind: "relaunch" } : { kind: "exit", code };
}

async function withTimeout(work: Promise<unknown>): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`No end after ${CLEANUP_TIMEOUT_MS} ms`)), CLEANUP_TIMEOUT_MS);
  });
  try {
    await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function runStep(name: string, step: () => void | Promise<void>): Promise<void> {
  try {
    await step();
  } catch (error) {
    console.error(`[restart] ${name} failed:`, error);
  }
}

/**
 * Exits the app and starts it again. Never rejects. `app.exit` skips `before-quit`, so the
 * cleanup of `before-quit` in `main.ts` is repeated here.
 */
export async function restartApp(): Promise<void> {
  // app.exit still sends "quit", where a downloaded update would be installed.
  await runStep("Keeping a downloaded update for later", disableUpdateInstallOnQuit);
  await runStep("Releasing the power save blocker", releaseAllPowerSave);
  await runStep("Stopping ExifTool", () => withTimeout(exiftool.end()));
  await runStep("Saving the browser storage", () => session.defaultSession.flushStorageData());
  // Last, so that it includes late saves.
  await runStep("Waiting for the settings", () => withTimeout(waitForSettingsWrites()));

  const mode = resolveRestartMode({
    isPackaged: app.isPackaged,
    platform: process.platform,
    env: process.env,
    argv: process.argv,
  });
  if (mode.kind === "relaunch") {
    await runStep("Starting the app again", () => app.relaunch(mode.options));
  }
  app.exit(mode.kind === "exit" ? mode.code : 0);
}
