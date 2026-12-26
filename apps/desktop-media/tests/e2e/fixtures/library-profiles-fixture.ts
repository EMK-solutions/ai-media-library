import fs from "node:fs";
import type { AddressInfo } from "node:net";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { test as base, type Electron, type ElectronApplication, type Page } from "@playwright/test";
import type { LibraryProfileSummary, SwitchLibraryResult } from "../../../src/shared/library-profile-ipc";
import { createBaseAppEnv, MAIN_JS, resolveElectronExecutablePath } from "./app-fixture";
import { startMockOllamaServer } from "./mock-ollama";
import { createTestImageFolder, removeTestImageFolder } from "./test-images";

const START_TIMEOUT_MS = 120_000;
const EXIT_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 200;

export interface LibraryTestApp {
  readonly userDataPath: string;
  /** Starts the app and waits until the database is "ready", or "failed" when expected. */
  start(expectedStage?: "ready" | "failed"): Promise<Page>;
  /** The running app, for example to replace an IPC handler. */
  app(): ElectronApplication;
  /** For an action that restarts the app: runs it, waits for the exit and starts again. */
  restartAfter(trigger: (page: Page) => Promise<void>, expectedStage?: "ready" | "failed"): Promise<Page>;
  /** Fails when the switch is refused. Waits for the exit, then starts again and waits for "ready". */
  switchTo(libraryId: string, options?: { stopRunningWork?: boolean }): Promise<Page>;
  quit(): Promise<void>;
}

/** Without these two folders, the app would open the user's real data. */
function requireTempFolders(env: Record<string, string>): void {
  const tempRoot = fs.realpathSync.native(os.tmpdir());
  for (const name of ["EMK_DESKTOP_USER_DATA_PATH", "EMK_DESKTOP_RUNTIME_ROOT_PATH"]) {
    const folder = env[name]?.trim();
    if (!folder) {
      throw new Error(`${name} is not set. The app was not started.`);
    }
    const relative = path.relative(tempRoot, fs.realpathSync.native(folder));
    if (relative === "" || relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)) {
      throw new Error(`${name} is not inside the temp folder: ${folder}. The app was not started.`);
    }
  }
}

async function waitForDatabaseStage(page: Page, expectedStage: "ready" | "failed"): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  for (;;) {
    const status = await page.evaluate(() => window.desktopApi.getDatabaseStartupStatus());
    if (status.stage === expectedStage) return;
    const isFinal = status.stage === "ready" || status.stage === "failed";
    if (isFinal || Date.now() > deadline) {
      throw new Error(
        `The database is "${status.stage}" instead of "${expectedStage}". ${status.error ?? ""}`,
      );
    }
    await page.waitForTimeout(POLL_INTERVAL_MS);
  }
}

function createLibraryTestApp(
  electron: Electron,
  userDataPath: string,
  env: Record<string, string>,
): LibraryTestApp {
  let running: { app: ElectronApplication; page: Page | null } | null = null;

  async function start(expectedStage: "ready" | "failed" = "ready"): Promise<Page> {
    if (running) {
      throw new Error("The app is already running.");
    }
    requireTempFolders(env);
    const app = await electron.launch({
      executablePath: resolveElectronExecutablePath(),
      args: [MAIN_JS],
      env,
    });
    running = { app, page: null };
    const page = await app.firstWindow({ timeout: START_TIMEOUT_MS });
    running.page = page;
    await page.waitForLoadState("domcontentloaded");
    await waitForDatabaseStage(page, expectedStage);
    return page;
  }

  function app(): ElectronApplication {
    if (!running) {
      throw new Error("The app is not running.");
    }
    return running.app;
  }

  async function restartAfter(
    trigger: (page: Page) => Promise<void>,
    expectedStage: "ready" | "failed" = "ready",
  ): Promise<Page> {
    const page = running?.page;
    if (!running || !page) {
      throw new Error("The app is not running.");
    }
    // Before the trigger, because the app can exit right away.
    const closed = running.app.waitForEvent("close", { timeout: EXIT_TIMEOUT_MS }).then(
      () => true,
      () => false,
    );
    await trigger(page);
    if (!(await closed)) {
      throw new Error("The app did not exit.");
    }
    running = null;
    return start(expectedStage);
  }

  async function switchTo(libraryId: string, options?: { stopRunningWork?: boolean }): Promise<Page> {
    let callError: unknown = null;
    const trigger = async (page: Page): Promise<void> => {
      let result: SwitchLibraryResult | null = null;
      try {
        result = await page.evaluate(
          (request) => window.desktopApi.libraryProfiles.switchTo(request.libraryId, request.options),
          { libraryId, options },
        );
      } catch (error) {
        // The exit can cut the answer off, so this counts only when the app does not close.
        callError = error;
      }
      if (result && !result.ok) {
        throw new Error(`The switch was refused (${result.reason}): ${result.message}`);
      }
    };
    try {
      return await restartAfter(trigger);
    } catch (error) {
      throw callError ?? error;
    }
  }

  async function quit(): Promise<void> {
    const app = running?.app;
    running = null;
    await app?.close();
  }

  return { userDataPath, start, app, restartAfter, switchTo, quit };
}

/**
 * Saves the folders of the open library. Call it only after "ready". The first save of the window
 * can overwrite the folders, so it saves until three reads in a row show them.
 */
export async function saveRoots(page: Page, roots: string[]): Promise<void> {
  const deadline = Date.now() + 30_000;
  let matchingReads = 0;
  while (matchingReads < 3) {
    if (Date.now() > deadline) {
      throw new Error(`The folders were not saved: ${roots.join(", ")}`);
    }
    const isSaved = await page.evaluate(async (libraryRoots) => {
      const settings = await window.desktopApi.getSettings();
      if (JSON.stringify(settings.libraryRoots) === JSON.stringify(libraryRoots)) return true;
      await window.desktopApi.saveSettings({ ...settings, libraryRoots });
      return false;
    }, roots);
    matchingReads = isSaved ? matchingReads + 1 : 0;
    await page.waitForTimeout(POLL_INTERVAL_MS);
  }
}

export async function createLibrary(page: Page, name: string): Promise<LibraryProfileSummary> {
  const result = await page.evaluate((value) => window.desktopApi.libraryProfiles.create(value), name);
  if (!result.ok) throw new Error(result.message);
  return result.library;
}

export async function listLibraries(page: Page): Promise<LibraryProfileSummary[]> {
  const result = await page.evaluate(() => window.desktopApi.libraryProfiles.list());
  if (!result.ok) throw new Error(result.message);
  return result.libraries;
}

const photoFolders: string[] = [];

/** A temp folder with two photos. Remove all of them with `removePhotoFolders` after the app quit. */
export function createPhotoFolder(): string {
  const folder = createTestImageFolder(2);
  photoFolders.push(folder);
  return folder;
}

export function removePhotoFolders(): void {
  photoFolders.splice(0).forEach(removeTestImageFolder);
}

export async function findFreePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "0.0.0.0", resolve);
  });
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

/**
 * One data folder per test, kept over all starts of the app. A switch only quits the app, because
 * Playwright cannot follow a restart. The fixture starts it again.
 */
export const test = base.extend<{ libraryApp: LibraryTestApp }>({
  libraryApp: async ({ playwright }, use) => {
    const folders: string[] = [];
    const createTempFolder = (prefix: string): string => {
      const folder = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
      folders.push(folder);
      return folder;
    };
    const ollama = await startMockOllamaServer();
    let app: LibraryTestApp | null = null;
    try {
      const userDataPath = createTempFolder("emk-e2e-userdata-");
      const runtimeRootPath = createTempFolder("emk-e2e-runtime-");
      app = createLibraryTestApp(playwright._electron, userDataPath, {
        ...createBaseAppEnv({ userDataPath, runtimeRootPath, ollamaBaseUrl: ollama.baseUrl }),
        EMK_E2E_QUIT_WITHOUT_RESTART: "1",
        EMK_E2E_SKIP_PRODUCT_INTRO: "1",
        EMK_E2E_SKIP_STARTUP_AI_MODELS_DOWNLOAD: "1",
      });
      await use(app);
    } finally {
      try {
        await app?.quit();
      } finally {
        await ollama.close();
        for (const folder of folders) {
          fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
        }
      }
    }
  },
});

export { expect } from "@playwright/test";
