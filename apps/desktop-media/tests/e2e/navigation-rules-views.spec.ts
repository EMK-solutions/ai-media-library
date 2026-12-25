import path from "node:path";
import type { ElectronApplication } from "@playwright/test";
import { expect, test } from "./fixtures/app-fixture";
import { clickSidebarLibraryRoot } from "./fixtures/desktop-sidebar";
import {
  addLibrary,
  chooseInFolderMenu,
  closeDuplicates,
  dashboardTitle,
  duplicatesTitle,
  emptyFoldersPage,
  expectDuplicatesResult,
  expectFolded,
  expectUnfolded,
  findDuplicatesFromTree,
  mainPanel,
  pageTitle,
  sidebarButton,
  toggleSidebarButton,
  waitForStoredSettings,
} from "./fixtures/navigation-rules-helpers";
import {
  createMoveChurnFixture,
  createTestImageFolder,
  removeMoveChurnFixture,
  removeTestImageFolder,
  type MoveChurnFixture,
} from "./fixtures/test-images";

/**
 * Pins how the views of a library open, cover each other and close, oddities included. The R numbers are the rules in
 * docs/IMPLEMENTATION-LOG/refactoring/2026-12_shared-app-nav/P3-navigation-actions.md.
 */

let firstLibrary: string;
let secondLibrary: string;
let nestedLibrary: MoveChurnFixture;

test.beforeAll(() => {
  firstLibrary = createTestImageFolder(2);
  secondLibrary = createTestImageFolder(2);
  nestedLibrary = createMoveChurnFixture();
});

test.afterAll(() => {
  removeTestImageFolder(firstLibrary);
  removeTestImageFolder(secondLibrary);
  removeMoveChurnFixture(nestedLibrary);
});

test.beforeEach(async ({ mainWindow }) => {
  await waitForStoredSettings(mainWindow);
});

/** Stands in for the rotation model, which is not available here. */
async function reportOneWronglyRotatedImage(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    const pipeline = { doneCount: 2, failedCount: 0, totalImages: 2, label: "done" };
    const gps = { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 };
    ipcMain.removeHandler("media:get-folder-ai-coverage");
    ipcMain.handle("media:get-folder-ai-coverage", (_event, folderPath: string, recursive: boolean) => ({
      folderPath,
      recursive,
      totalImages: 2,
      photo: pipeline,
      face: pipeline,
      semantic: pipeline,
      rotation: { ...pipeline, issueCount: 1 },
      speech: { doneCount: 0, failedCount: 0, totalImages: 0, label: "empty" },
      geo: {
        images: { ...gps, total: 2, withoutGpsCount: 2 },
        videos: gps,
        locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
      },
    }));
  });
}

test.describe("Navigation rules with one library", () => {
  test.beforeEach(async ({ electronApp, mainWindow }) => {
    await addLibrary(electronApp, mainWindow, firstLibrary);
  });

  test("views opened from Insights close to their hub, and Folders and Settings leave it (R2, R18, R20)", async ({
    mainWindow,
  }) => {
    await sidebarButton(mainWindow, "Insights").click();
    await sidebarButton(mainWindow, "Folder analysis status").click();
    await expect(dashboardTitle(mainWindow, "without subfolders")).toBeVisible();
    await mainPanel(mainWindow).getByRole("button", { name: "Back to images", exact: true }).click();
    await expect(pageTitle(mainWindow, "Folder analysis status")).toBeVisible();

    await sidebarButton(mainWindow, "Folders").click();
    await expect(pageTitle(mainWindow, "Folder analysis status")).toBeHidden();
    await expect(emptyFoldersPage(mainWindow)).toBeVisible();

    await sidebarButton(mainWindow, "Insights").click();
    await sidebarButton(mainWindow, "Wrongly rotated images").click();
    await expect(mainPanel(mainWindow).getByText("Include subfolders")).toBeVisible();
    await expect(pageTitle(mainWindow, "Wrongly rotated images")).toBeHidden();
    await mainPanel(mainWindow).getByRole("button", { name: "Close wrongly rotated images" }).click();
    await expect(pageTitle(mainWindow, "Wrongly rotated images")).toBeVisible();

    await sidebarButton(mainWindow, "Settings").click();
    await expect(pageTitle(mainWindow, "Settings")).toBeVisible();
    await expect(pageTitle(mainWindow, "Wrongly rotated images")).toBeHidden();
  });

  test("a rotation review opened from the dashboard closes to it, and that still closes to the hub (R18, R20)", async ({
    electronApp,
    mainWindow,
  }) => {
    await reportOneWronglyRotatedImage(electronApp);
    const main = mainPanel(mainWindow);
    await sidebarButton(mainWindow, "Insights").click();
    await sidebarButton(mainWindow, "Folder analysis status").click();
    await main.getByRole("button", { name: "View wrongly rotated images" }).first().click();
    await expect(main.getByText("Include subfolders")).toBeVisible();
    await expect(dashboardTitle(mainWindow, "without subfolders")).toBeHidden();

    // No folder is selected, so the dashboard only shows again when its folder was kept.
    await main.getByRole("button", { name: "Close wrongly rotated images" }).click();
    await expect(dashboardTitle(mainWindow, "without subfolders")).toBeVisible();
    await main.getByRole("button", { name: "Back to images", exact: true }).click();
    await expect(pageTitle(mainWindow, "Folder analysis status")).toBeVisible();
  });

  test("duplicates cover the dashboard until they are closed, and People closes them (R2, R17, R26)", async ({
    mainWindow,
  }) => {
    await findDuplicatesFromTree(mainWindow, firstLibrary);
    await chooseInFolderMenu(mainWindow, firstLibrary, ["Dashboard"]);
    await expect(duplicatesTitle(mainWindow)).toBeVisible();
    await expect(dashboardTitle(mainWindow, "without subfolders")).toBeHidden();
    await closeDuplicates(mainWindow);
    await expect(dashboardTitle(mainWindow, "without subfolders")).toBeVisible();

    await findDuplicatesFromTree(mainWindow, firstLibrary);
    await sidebarButton(mainWindow, "People").click();
    await expect(pageTitle(mainWindow, "People")).toBeVisible();
    await expect(duplicatesTitle(mainWindow)).toBeHidden();
  });
});

test.describe("Navigation rules with two libraries", () => {
  test("a hub opens above People and gets its view back; a folder in the tree closes all (R11, R13, R16, R27)", async ({
    electronApp,
    mainWindow,
  }) => {
    await addLibrary(electronApp, mainWindow, firstLibrary);
    await addLibrary(electronApp, mainWindow, secondLibrary);
    await sidebarButton(mainWindow, "People").click();
    await expect(pageTitle(mainWindow, "People")).toBeVisible();

    await sidebarButton(mainWindow, "Insights").click();
    await sidebarButton(mainWindow, "Duplicate files").click();
    await expect(pageTitle(mainWindow, "Duplicate files")).toBeVisible();
    await expect(pageTitle(mainWindow, "People")).toBeHidden();

    await mainPanel(mainWindow).getByTitle(path.normalize(secondLibrary), { exact: true }).click();
    await expectDuplicatesResult(mainWindow);
    await expect(mainPanel(mainWindow).getByText(path.normalize(secondLibrary))).toBeVisible();
    await closeDuplicates(mainWindow);
    await expect(pageTitle(mainWindow, "Duplicate files")).toBeVisible();

    await sidebarButton(mainWindow, "Folders").click();
    await expect(pageTitle(mainWindow, "Duplicate files")).toBeHidden();
    await findDuplicatesFromTree(mainWindow, firstLibrary);
    await clickSidebarLibraryRoot(mainWindow, firstLibrary);
    await expect(duplicatesTitle(mainWindow)).toBeHidden();
    await expect(mainPanel(mainWindow).getByRole("img", { name: "test-photo-1.jpg" })).toBeVisible();
  });
});

test("the dashboard of a subfolder link keeps the Insights page and no longer closes to its hub (R17)", async ({
  electronApp,
  mainWindow,
}) => {
  await addLibrary(electronApp, mainWindow, nestedLibrary.root);
  const main = mainPanel(mainWindow);
  await sidebarButton(mainWindow, "Insights").click();
  await sidebarButton(mainWindow, "Folder analysis status").click();
  await expect(dashboardTitle(mainWindow, "with subfolders")).toBeVisible();
  await main.getByRole("tab", { name: "Subfolders", exact: true }).click();
  await main.getByRole("button", { name: "AI analysis dashboard: sub-a", exact: true }).click();
  await expect(dashboardTitle(mainWindow, "without subfolders")).toBeVisible();

  // Expanding the sidebar unfolds the section of the open page, so Insights still has one.
  await sidebarButton(mainWindow, "Insights").click();
  await expectFolded(mainWindow, "Insights");
  await toggleSidebarButton(mainWindow, "Collapse").click();
  await toggleSidebarButton(mainWindow, "Expand").click();
  await expectUnfolded(mainWindow, "Insights");

  await main.getByRole("button", { name: "Back to images", exact: true }).click();
  await expect(main.getByRole("img", { name: "stays.jpg" })).toBeVisible();
  await expect(pageTitle(mainWindow, "Folder analysis status")).toBeHidden();
});
