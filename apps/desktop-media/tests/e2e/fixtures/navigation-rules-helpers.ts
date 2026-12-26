import path from "node:path";
import { expect, type ElectronApplication, type Locator, type Page } from "@playwright/test";
import { mainPanel, sidebarButton } from "./desktop-sidebar";
import { mockFolderDialog } from "./mock-dialog";

/** Shared by the two navigation-rules specs. */

/**
 * The app reads its settings 50ms after start and then replaces the library list with the stored
 * one, so a folder added before that disappears again. The second read returns after the app's.
 */
export async function waitForStoredSettings(page: Page): Promise<void> {
  await page.waitForTimeout(500);
  await page.evaluate(async () => {
    await window.desktopApi.getSettings();
  });
}

/** The title of a page or an Insights hub. The rotation review has the name of its hub, but at another level. */
export function pageTitle(page: Page, name: string): Locator {
  return mainPanel(page).getByRole("heading", { level: 1, name, exact: true });
}

export function duplicatesTitle(page: Page): Locator {
  return mainPanel(page).getByRole("heading", { name: /^Duplicates in folder/ });
}

/** The title depends on whether the folder has subfolders. */
export function dashboardTitle(page: Page, folder: "with subfolders" | "without subfolders"): Locator {
  const name = folder === "with subfolders" ? "Folder tree analysis summary" : "Folder analysis summary";
  return mainPanel(page).getByRole("heading", { name, exact: true });
}

/** Only the arrow folds the content of an entry, and its name says what it does next. */
export async function expectUnfolded(page: Page, name: "Folders" | "Albums"): Promise<void> {
  await expect(sidebarButton(page, `Collapse ${name}`)).toHaveAttribute("aria-expanded", "true");
}

export async function expectFolded(page: Page, name: "Folders" | "Albums"): Promise<void> {
  await expect(sidebarButton(page, `Expand ${name}`)).toHaveAttribute("aria-expanded", "false");
}

export function emptyFoldersPage(page: Page): Locator {
  return mainPanel(page).getByText("Select a folder to view media").last();
}

export async function addLibrary(electronApp: ElectronApplication, page: Page, folder: string): Promise<void> {
  await mockFolderDialog(electronApp, folder);
  await page.getByRole("button", { name: "Add library folder" }).click();
  await expect(sidebarButton(page, path.normalize(folder))).toBeVisible();
}

export async function chooseInFolderMenu(page: Page, folder: string, items: string[]): Promise<void> {
  await sidebarButton(page, path.normalize(folder)).click({ button: "right" });
  const menu = page.getByRole("menu");
  for (const name of items) {
    await menu.getByRole("menuitem", { name, exact: true }).click();
  }
  await expect(menu).toBeHidden();
}

/** Opens the duplicates view and waits for the result, which replaces the waiting view. */
export async function findDuplicatesFromTree(page: Page, folder: string): Promise<void> {
  await chooseInFolderMenu(page, folder, ["Find duplicates", "Start"]);
  await expectDuplicatesResult(page);
}

export async function expectDuplicatesResult(page: Page): Promise<void> {
  await expect(duplicatesTitle(page)).toBeVisible();
  await expect(mainPanel(page).getByText(/^Results appear here when the scan finishes/)).toBeHidden({
    timeout: 60_000,
  });
  await expect(duplicatesTitle(page)).toBeVisible();
}

export async function closeDuplicates(page: Page): Promise<void> {
  await mainPanel(page).getByRole("button", { name: "Exit duplicates view" }).click();
  await expect(duplicatesTitle(page)).toBeHidden();
}
