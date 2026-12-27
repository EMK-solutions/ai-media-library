import path from "node:path";
import type { ElectronApplication, Page } from "@playwright/test";
import { IPC_CHANNELS, type AppSettings, type DesktopPersonTagWithFaceCount } from "../../src/shared/ipc";
import { expect } from "../e2e/fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainDesktopSidebar } from "../e2e/fixtures/desktop-sidebar";
import { mockFolderDialog } from "../e2e/fixtures/mock-dialog";
import { dismissScanCard, mainPanel, pageTitle, sidebarButton, waitForNoSpinner } from "./capture-helpers";
import { mockFolderStates } from "./mock-folder-states";
import { createVisualLibrary, type VisualLibrary } from "./visual-library";

export const PEOPLE: DesktopPersonTagWithFaceCount[] = [
  ["Alex Sample", "1984-03-12", 214, 18, true],
  ["Maximiliane Alexandra Sample-Winterfeld", "2016-11-02", 96, 7, false],
  ["Grandpa Joe", null, 31, 0, false],
].map(([label, birthDate, taggedFaceCount, similarFaceCount, pinned], index) => ({
  id: `visual-person-${index}`,
  label,
  birthDate,
  taggedFaceCount,
  similarFaceCount,
  pinned,
})) as DesktopPersonTagWithFaceCount[];

/** Replaces the list of persons with three fixed ones. */
export async function mockPeople(electronApp: ElectronApplication): Promise<void> {
  await electronApp.evaluate(
    ({ ipcMain }, { channel, people }) => {
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, () => people);
    },
    { channel: IPC_CHANNELS.listPersonTagsWithFaceCounts, people: PEOPLE },
  );
}

/** Settings to change. Everything that is left out keeps its value. */
interface SettingsChange {
  speechAnalysis?: Partial<AppSettings["speechAnalysis"]>;
  folderScanning?: Partial<AppSettings["folderScanning"]>;
}

/**
 * This saves past the store, so it waits until the app's own save at the start and this one have both
 * come back. A late one would replace the library folder that the next step adds.
 */
export async function changeSettings(page: Page, change: SettingsChange): Promise<void> {
  await page.evaluate(async ({ speechAnalysis, folderScanning }) => {
    const quietMs = 1_000;
    let lastSave = Date.now();
    const stop = window.desktopApi.onSettingsSaved(() => {
      lastSave = Date.now();
    });
    const settle = async (): Promise<void> => {
      while (Date.now() - lastSave < quietMs) await new Promise((resolve) => setTimeout(resolve, 100));
    };
    await settle();
    const settings = await window.desktopApi.getSettings();
    await window.desktopApi.saveSettings({
      ...settings,
      speechAnalysis: { ...settings.speechAnalysis, ...speechAnalysis },
      folderScanning: { ...settings.folderScanning, ...folderScanning },
    });
    await settle();
    stop();
  }, change);
}

export async function openVisualLibrary(
  electronApp: ElectronApplication,
  page: Page,
  folderStates?: Parameters<typeof mockFolderStates>[2],
): Promise<VisualLibrary> {
  const library = createVisualLibrary();
  await mockFolderStates(electronApp, library, folderStates);
  // The speech card and its numbers only show when the user has turned the feature on.
  await changeSettings(page, { speechAnalysis: { enabled: true } });
  await mockFolderDialog(electronApp, library.root);
  await page.getByRole("button", { name: "Add library folder" }).click();
  await clickSidebarLibraryRoot(page, library.root);
  await page.evaluate(async (folderPath) => {
    await window.desktopApi.scanFolderMetadata({ folderPath, recursive: true });
  }, library.root);
  await expect(sidebarButton(page, path.basename(library.longName))).toBeVisible();
  await waitForNoSpinner(mainDesktopSidebar(page));
  await dismissScanCard(page);
  return library;
}

/** A click scrolls the tree sideways to the middle of a long row, which hides the icons and names. */
export async function showTreeStart(page: Page): Promise<void> {
  await sidebarButton(page, "2023 Winter").evaluate((row) => {
    for (let element = row.parentElement; element; element = element.parentElement) element.scrollLeft = 0;
  });
}

export async function selectFolder(page: Page, folderPath: string): Promise<void> {
  await sidebarButton(page, path.basename(folderPath)).click();
  await expect(mainPanel(page).locator("img[alt]")).toHaveCount(4, { timeout: 60_000 });
  await showTreeStart(page);
  await dismissScanCard(page);
}

export async function openRootDashboard(page: Page, library: VisualLibrary): Promise<void> {
  await sidebarButton(page, library.root).click({ button: "right" });
  const menu = page.locator("[data-sidebar-tree-menu][role='menu']").first();
  await menu.getByRole("menuitem", { name: "Dashboard", exact: true }).click();
  await expect(pageTitle(page, `Folder analysis: ${path.basename(library.root)}`)).toBeVisible();
  await showTreeStart(page);
  await expect(mainPanel(page).getByText("Location extracted")).toBeVisible({ timeout: 60_000 });
  await waitForNoSpinner(mainPanel(page));
}
