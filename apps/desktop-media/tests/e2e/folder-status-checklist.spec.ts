import path from "node:path";
import type { ElectronApplication, Page } from "@playwright/test";
import { expect, restartApp, test } from "./fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainDesktopSidebar, mainPanel } from "./fixtures/desktop-sidebar";
import { folderStatusMark, setFolderStatusJobs } from "./fixtures/folder-status";
import { addLibrary } from "./fixtures/navigation-rules-helpers";
import { createTestImageFolder, removeTestImageFolder } from "./fixtures/test-images";

/** Settings -> "Counts toward folder status": the jobs that decide the mark in the tree and the status line. */

let folder: string;

test.beforeAll(() => {
  folder = createTestImageFolder(2);
});

test.afterAll(() => {
  removeTestImageFolder(folder);
});

/** Search and faces are done, image analysis is not. No AI model is needed. Only the asked jobs are in the answer. */
async function reportOpenImageAnalysis(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    const counts: Record<string, { done: number; failed: number; total: number }> = {
      semantic: { done: 148, failed: 0, total: 148 },
      face: { done: 148, failed: 0, total: 148 },
      photo: { done: 40, failed: 0, total: 148 },
    };
    ipcMain.removeHandler("media:get-folder-status-progress");
    ipcMain.handle("media:get-folder-status-progress", (_event, folderPaths: string[], jobs: string[]) =>
      Object.fromEntries(
        folderPaths.map((folderPath) => [folderPath, Object.fromEntries(jobs.map((job) => [job, counts[job]]))]),
      ),
    );
  });
}

function stripJobs(page: Page): ReturnType<Page["locator"]> {
  return mainPanel(page).locator("[aria-busy] [data-status]");
}

test("the selected jobs decide the folder mark and the status line, and survive a restart", async ({
  electronApp,
  mainWindow,
}) => {
  const root = path.normalize(folder);
  const mark = folderStatusMark(mainWindow, root);
  const row = mainDesktopSidebar(mainWindow).getByRole("button", { name: root, exact: true });

  await addLibrary(electronApp, mainWindow, folder);
  await clickSidebarLibraryRoot(mainWindow, folder);
  await mainWindow.evaluate(async (folderPath) => {
    await window.desktopApi.scanFolderMetadata({ folderPath, recursive: true });
  }, folder);
  await expect(mark).toHaveAttribute("data-folder-status", "notStarted");
  await expect(row).toHaveAccessibleDescription(/Image analysis: 0 of 2/);
  await expect(stripJobs(mainWindow)).toHaveCount(3);

  // The folder has no videos.
  await setFolderStatusJobs(mainWindow, ["Speech to text"]);
  await expect(mark).toHaveAttribute("data-folder-status", "empty");
  await expect(stripJobs(mainWindow)).toHaveCount(0);

  await reportOpenImageAnalysis(electronApp);
  await setFolderStatusJobs(mainWindow, ["AI search index", "Face detection", "Image analysis"]);
  await expect(mark).toHaveAttribute("data-folder-status", "inProgress");
  await expect(row).toHaveAccessibleDescription("In progress. Image analysis: 40 of 148");
  await setFolderStatusJobs(mainWindow, ["AI search index", "Face detection"]);
  await expect(mark).toHaveAttribute("data-folder-status", "done");

  await setFolderStatusJobs(mainWindow, []);
  await expect(row).toBeVisible();
  await expect(mark).toHaveCount(0);
  await expect(stripJobs(mainWindow)).toHaveCount(0);

  await expect
    .poll(() => mainWindow.evaluate(async () => (await window.desktopApi.getSettings()).folderScanning))
    .toMatchObject({ folderStatusJobs: [] });
  const restarted = await restartApp(electronApp);
  try {
    const page = await restarted.firstWindow({ timeout: 180_000 });
    await clickSidebarLibraryRoot(page, folder);
    await expect(folderStatusMark(page, root)).toHaveCount(0);
    await setFolderStatusJobs(page, ["Image analysis"]);
    await expect(folderStatusMark(page, root)).toHaveAttribute("data-folder-status", "notStarted");
  } finally {
    await restarted.close();
  }
});
