import path from "node:path";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainDesktopSidebar } from "./fixtures/desktop-sidebar";
import { mockFolderDialog } from "./fixtures/mock-dialog";
import { createTestImageFolder, removeTestImageFolder } from "./fixtures/test-images";

/**
 * Pins how the views follow each other, oddities included. The R numbers are the rules in
 * docs/IMPLEMENTATION-LOG/refactoring/2026-12_shared-app-nav/P3-navigation-actions.md.
 */

let firstLibrary: string;
let secondLibrary: string;

test.beforeAll(() => {
  firstLibrary = createTestImageFolder(2);
  secondLibrary = createTestImageFolder(2);
});

test.afterAll(() => {
  removeTestImageFolder(firstLibrary);
  removeTestImageFolder(secondLibrary);
});

test.beforeEach(async ({ mainWindow }) => {
  // The app reads its settings 50ms after start and then replaces the library list with the stored
  // one, so a folder added before that disappears again. The second read returns after the app's.
  await mainWindow.waitForTimeout(500);
  await mainWindow.evaluate(async () => {
    await window.desktopApi.getSettings();
  });
});

function sidebarButton(page: Page, name: string): Locator {
  return mainDesktopSidebar(page).getByRole("button", { name, exact: true });
}

function mainPanel(page: Page): Locator {
  return page.getByRole("main");
}

/** The title of a page or an Insights hub. The rotation review has the name of its hub, but at another level. */
function pageTitle(page: Page, name: string): Locator {
  return mainPanel(page).getByRole("heading", { level: 1, name, exact: true });
}

function duplicatesTitle(page: Page): Locator {
  return mainPanel(page).getByRole("heading", { name: /^Duplicates in folder/ });
}

/** The test libraries have no subfolders. With subfolders the title is "Folder tree analysis summary". */
function dashboardTitle(page: Page): Locator {
  return mainPanel(page).getByRole("heading", { name: "Folder analysis summary", exact: true });
}

async function expectUnfolded(page: Page, name: string): Promise<void> {
  await expect(sidebarButton(page, name)).toHaveAttribute("aria-expanded", "true");
}

async function expectFolded(page: Page, name: string): Promise<void> {
  await expect(sidebarButton(page, name)).toHaveAttribute("aria-expanded", "false");
}

function toggleSidebarButton(page: Page, name: "Collapse" | "Expand"): Locator {
  return page.getByRole("complementary").getByRole("button", { name, exact: true });
}

async function addLibrary(electronApp: ElectronApplication, page: Page, folder: string): Promise<void> {
  await mockFolderDialog(electronApp, folder);
  await page.getByRole("button", { name: "Add library folder" }).click();
  await expect(sidebarButton(page, path.normalize(folder))).toBeVisible();
}

async function chooseInFolderMenu(page: Page, folder: string, items: string[]): Promise<void> {
  await sidebarButton(page, path.normalize(folder)).click({ button: "right" });
  const menu = page.getByRole("menu");
  for (const name of items) {
    await menu.getByRole("menuitem", { name, exact: true }).click();
  }
  await expect(menu).toBeHidden();
}

/** Opens the duplicates view and waits for the result, which replaces the waiting view. */
async function findDuplicatesFromTree(page: Page, folder: string): Promise<void> {
  await chooseInFolderMenu(page, folder, ["Find duplicates", "Start"]);
  await expectDuplicatesResult(page);
}

async function expectDuplicatesResult(page: Page): Promise<void> {
  await expect(duplicatesTitle(page)).toBeVisible();
  await expect(mainPanel(page).getByText(/^Results appear here when the scan finishes/)).toBeHidden({
    timeout: 60_000,
  });
  await expect(duplicatesTitle(page)).toBeVisible();
}

async function closeDuplicates(page: Page): Promise<void> {
  await mainPanel(page).getByRole("button", { name: "Exit duplicates view" }).click();
  await expect(duplicatesTitle(page)).toBeHidden();
}

test.describe("Navigation rules without a library", () => {
  test("a second click folds a section and keeps the page; Documents and Insights only fold (R4, R6)", async ({
    mainWindow,
  }) => {
    const emptyFoldersPage = mainPanel(mainWindow).getByText("Select a folder to view media").last();
    await expectUnfolded(mainWindow, "Folders");

    for (const section of ["Insights", "Documents"]) {
      await sidebarButton(mainWindow, section).click();
      await expectUnfolded(mainWindow, section);
      await expectFolded(mainWindow, "Folders");
      await expect(emptyFoldersPage).toBeVisible();
      await sidebarButton(mainWindow, section).click();
      await expectFolded(mainWindow, section);
      await expect(emptyFoldersPage).toBeVisible();
    }

    await sidebarButton(mainWindow, "Albums").click();
    await expectUnfolded(mainWindow, "Albums");
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
    await sidebarButton(mainWindow, "Albums").click();
    await expectFolded(mainWindow, "Albums");
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
  });

  test("collapsed sidebar: People leaves it collapsed, Albums expands it (R5)", async ({ mainWindow }) => {
    await toggleSidebarButton(mainWindow, "Collapse").click();
    await sidebarButton(mainWindow, "People").click();
    await expect(pageTitle(mainWindow, "People")).toBeVisible();
    await expect(toggleSidebarButton(mainWindow, "Expand")).toBeVisible();

    // Nothing is unfolded after People, which only shows once the sidebar is expanded.
    await toggleSidebarButton(mainWindow, "Expand").click();
    await expect(toggleSidebarButton(mainWindow, "Collapse")).toBeVisible();
    await expectFolded(mainWindow, "People");
    await expectFolded(mainWindow, "Folders");

    await toggleSidebarButton(mainWindow, "Collapse").click();
    await sidebarButton(mainWindow, "Albums").click();
    await expect(toggleSidebarButton(mainWindow, "Collapse")).toBeVisible();
    await expectUnfolded(mainWindow, "Albums");
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
  });

  // An oddity of the old sidebar, not a wish: expanding it unfolds the section of the open page,
  // which wins over the section that was clicked.
  test("collapsed sidebar with Invoices & Receipts open: Insights unfolds Documents (R8)", async ({
    mainWindow,
  }) => {
    await sidebarButton(mainWindow, "Documents").click();
    await sidebarButton(mainWindow, "Invoices & Receipts").click();
    const closeGuide = mainWindow.getByRole("button", { name: "Close guide" });
    await closeGuide.click();
    await expect(closeGuide).toBeHidden();

    await toggleSidebarButton(mainWindow, "Collapse").click();
    await sidebarButton(mainWindow, "Insights").click();
    await expect(toggleSidebarButton(mainWindow, "Collapse")).toBeVisible();
    await expectUnfolded(mainWindow, "Documents");
    await expectFolded(mainWindow, "Insights");
    await expect(mainPanel(mainWindow).getByRole("heading", { name: "Invoices & Receipts" })).toBeVisible();
  });

  test("Albums keeps an open smart album while another section is shown (R3)", async ({ mainWindow }) => {
    await sidebarButton(mainWindow, "Albums").click();
    await sidebarButton(mainWindow, "SMART ALBUMS").click();
    await sidebarButton(mainWindow, "Country > Area > City").click();
    await expect(pageTitle(mainWindow, "Country > Area > City")).toBeVisible();

    await sidebarButton(mainWindow, "Folders").click();
    await expect(pageTitle(mainWindow, "Country > Area > City")).toBeHidden();

    await sidebarButton(mainWindow, "Albums").click();
    await expect(pageTitle(mainWindow, "Country > Area > City")).toBeVisible();
  });
});

test.describe("Navigation rules with one library", () => {
  test.beforeEach(async ({ electronApp, mainWindow }) => {
    await addLibrary(electronApp, mainWindow, firstLibrary);
  });

  test("views opened from Insights close to their hub, and Folders leaves the hub (R2, R18, R20)", async ({
    mainWindow,
  }) => {
    await sidebarButton(mainWindow, "Insights").click();
    await sidebarButton(mainWindow, "Folder analysis status").click();
    await expect(dashboardTitle(mainWindow)).toBeVisible();
    await mainPanel(mainWindow).getByRole("button", { name: "Back to images", exact: true }).click();
    await expect(pageTitle(mainWindow, "Folder analysis status")).toBeVisible();

    await sidebarButton(mainWindow, "Folders").click();
    await expect(pageTitle(mainWindow, "Folder analysis status")).toBeHidden();
    await expect(mainPanel(mainWindow).getByText("Select a folder to view media").last()).toBeVisible();

    await sidebarButton(mainWindow, "Insights").click();
    await sidebarButton(mainWindow, "Wrongly rotated images").click();
    await expect(mainPanel(mainWindow).getByText("Include subfolders")).toBeVisible();
    await expect(pageTitle(mainWindow, "Wrongly rotated images")).toBeHidden();
    await mainPanel(mainWindow).getByRole("button", { name: "Close wrongly rotated images" }).click();
    await expect(pageTitle(mainWindow, "Wrongly rotated images")).toBeVisible();
  });

  test("duplicates cover the dashboard until they are closed, and People closes them (R2, R17, R26)", async ({
    mainWindow,
  }) => {
    await findDuplicatesFromTree(mainWindow, firstLibrary);
    await chooseInFolderMenu(mainWindow, firstLibrary, ["Dashboard"]);
    await expect(duplicatesTitle(mainWindow)).toBeVisible();
    await expect(dashboardTitle(mainWindow)).toBeHidden();
    await closeDuplicates(mainWindow);
    await expect(dashboardTitle(mainWindow)).toBeVisible();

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
