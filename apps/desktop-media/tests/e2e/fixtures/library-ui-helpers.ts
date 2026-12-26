/** Locators and steps of the library UI. */
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { expect } from "./library-profiles-fixture";
import { mainDesktopSidebar } from "./desktop-sidebar";

export const sidebar = (page: Page): Locator => page.getByRole("complementary");

export const switcher = (page: Page): Locator => sidebar(page).getByRole("button", { name: /^Librar/ });

export const libraryMenu = (page: Page): Locator => page.getByRole("menu", { name: "Libraries" });

export const folderRoot = (page: Page, folder: string): Locator =>
  mainDesktopSidebar(page).getByRole("button", { name: path.normalize(folder), exact: true });

/** In the panel without folders, beside the "Folders" header with them. */
export const addFolderButton = (page: Page): Locator =>
  sidebar(page).getByRole("button", { name: "Add library folder", exact: true });

export const sidebarButton = (page: Page, name: string): Locator =>
  sidebar(page).getByRole("button", { name, exact: true });

/** Opens the switch question of another library through the menu. */
export async function chooseLibrary(page: Page, name: string): Promise<Locator> {
  await switcher(page).click();
  await libraryMenu(page).getByRole("menuitemradio", { name, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: `Open “${name}”?` });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Moves the focus forward with Tab, as a keyboard user does. */
export async function tabTo(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeEnabled();
  for (let presses = 0; presses < 40; presses += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  await expect(target).toBeFocused();
}

/**
 * Call it before adding a folder. The returned function waits until the scan that adding starts has
 * ended, because a switch during it asks about running work.
 */
export async function watchFolderScan(page: Page): Promise<() => Promise<void>> {
  await page.evaluate(() => {
    const state = window as unknown as { e2eScanDone?: boolean };
    state.e2eScanDone = false;
    window.desktopApi.onMetadataScanProgress((event) => {
      if (event.type === "job-completed") state.e2eScanDone = true;
    });
  });
  return async () => {
    await page.waitForFunction(() => (window as unknown as { e2eScanDone?: boolean }).e2eScanDone === true);
  };
}
