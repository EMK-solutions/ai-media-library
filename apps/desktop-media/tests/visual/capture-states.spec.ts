import path from "node:path";
import type { ElectronApplication, Page } from "@playwright/test";
import type { DesktopPersonTagWithFaceCount } from "../../src/shared/ipc";
import { expect, test } from "../e2e/fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainDesktopSidebar } from "../e2e/fixtures/desktop-sidebar";
import { mockFolderDialog } from "../e2e/fixtures/mock-dialog";
import { SMALL_VIEWPORT } from "../e2e/fixtures/visual-capture";
import {
  capture,
  dismissScanCard,
  mainPanel,
  prepareWindow,
  refreshPipelineStrip,
  sidebarButton,
  waitForNoSpinner,
  waitForPipelineStrip,
} from "./capture-helpers";
import { mockFolderStates } from "./mock-folder-states";
import { createVisualLibrary, type VisualLibrary } from "./visual-library";

const PEOPLE: DesktopPersonTagWithFaceCount[] = [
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

/** The speech card and its numbers only show when the user has turned the feature on. */
async function enableSpeech(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const settings = await window.desktopApi.getSettings();
    await window.desktopApi.saveSettings({
      ...settings,
      speechAnalysis: { ...settings.speechAnalysis, enabled: true },
    });
  });
}

async function openVisualLibrary(electronApp: ElectronApplication, page: Page): Promise<VisualLibrary> {
  const library = createVisualLibrary();
  await mockFolderStates(electronApp, library);
  await enableSpeech(page);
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
async function showTreeStart(page: Page): Promise<void> {
  await sidebarButton(page, "2023 Winter").evaluate((row) => {
    for (let element = row.parentElement; element; element = element.parentElement) element.scrollLeft = 0;
  });
}

async function selectFolder(page: Page, folderPath: string): Promise<void> {
  await sidebarButton(page, path.basename(folderPath)).click();
  await expect(mainPanel(page).locator("img[alt]")).toHaveCount(4, { timeout: 60_000 });
  await showTreeStart(page);
  await dismissScanCard(page);
}

async function openRootDashboard(page: Page, library: VisualLibrary): Promise<void> {
  await sidebarButton(page, library.root).click({ button: "right" });
  const menu = page.locator("[data-sidebar-tree-menu][role='menu']").first();
  await menu.getByRole("menuitem", { name: "Dashboard", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Folder tree analysis summary" })).toBeVisible();
  await showTreeStart(page);
  await expect(mainPanel(page).getByText("Location extracted")).toBeVisible({ timeout: 60_000 });
  await waitForNoSpinner(mainPanel(page));
}

async function openDashboardTab(page: Page, tab: string): Promise<void> {
  await page.getByRole("tab", { name: tab, exact: true }).click();
  const panel = mainPanel(page);
  await expect(panel.locator("table")).toBeVisible();
  const toggle = panel.locator("table button[aria-expanded='false']", { hasText: "Sub-folders" });
  if (await toggle.isVisible()) await toggle.click();
  await expect(panel.locator("tbody").getByText("2023 Winter")).toBeVisible();
  await waitForNoSpinner(panel);
}

/** Scrolls the dashboard 200px down and fully right, at the small size. */
async function scrollDashboardTable(page: Page): Promise<void> {
  await page.setViewportSize(SMALL_VIEWPORT);
  await page.mouse.move(0, 0);
  const position = await mainPanel(page)
    .locator("table")
    .evaluate((table) => {
      const overflows = (element: Element): boolean => /auto|scroll/.test(getComputedStyle(element).overflowY);
      let pane = table.parentElement!;
      while (!overflows(pane)) pane = pane.parentElement!;
      pane.scrollTop = 200;
      pane.scrollLeft = pane.scrollWidth;
      return { top: pane.scrollTop, right: pane.scrollLeft };
    });
  expect(position.top).toBe(200);
}

test.beforeEach(async ({ mainWindow }) => {
  test.setTimeout(600_000);
  await prepareWindow(mainWindow);
});

test("tree and strip states", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await selectFolder(mainWindow, library.inProgress);
  await waitForPipelineStrip(mainWindow);
  await capture(mainWindow, "34-tree-states");
  await capture(mainWindow, "45-folders-1024", { size: SMALL_VIEWPORT });

  await selectFolder(mainWindow, library.failed);
  const strip = await refreshPipelineStrip(mainWindow);
  // Failed files count as processed, so all three chips show the check mark today.
  await expect(strip.locator("svg.lucide-check")).toHaveCount(3);
  await capture(mainWindow, "35-strip-failed");
});

test("dashboard states", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await openRootDashboard(mainWindow, library);
  const faceCard = mainPanel(mainWindow).locator("section", {
    has: mainWindow.getByRole("heading", { name: "Face detection and recognition" }),
  });
  await faceCard.last().getByRole("button", { name: "Expand details" }).click();
  await expect(faceCard.last().getByText("With tagged faces").first()).toBeVisible();
  await capture(mainWindow, "36-dashboard-states", { tall: true });
  await capture(mainWindow, "42-dashboard-1024", { size: SMALL_VIEWPORT });

  const tabs = [
    ["37-subfolders-states", "Subfolders", "43-subfolders-1024"],
    ["38-face-states", "Face detection", "44-face-1024"],
    ["39-speech-states", "Speech to text", null],
    ["40-geo-states", "Geo-location", null],
  ] as const;
  for (const [name, tab, smallName] of tabs) {
    await openDashboardTab(mainWindow, tab);
    await capture(mainWindow, name, { tall: true });
    if (!smallName) continue;
    await scrollDashboardTable(mainWindow);
    await capture(mainWindow, smallName, { size: SMALL_VIEWPORT });
  }

  await openDashboardTab(mainWindow, "Subfolders");
  await mainWindow.getByRole("button", { name: "Open failed files list: 3" }).click();
  await expect(mainWindow.getByRole("heading", { name: "Folder AI failed files" })).toBeVisible();
  await expect(mainPanel(mainWindow).getByText(/^Resolution: \d+ x \d+$/)).toHaveCount(2);
  await capture(mainWindow, "41-failed-list");
});

test("settings and people at the small size", async ({ electronApp, mainWindow }) => {
  await sidebarButton(mainWindow, "Settings").click();
  await expect(mainPanel(mainWindow).getByRole("checkbox", { name: "Hide advanced settings" })).toBeVisible();
  await capture(mainWindow, "46-settings-1024", { size: SMALL_VIEWPORT });

  await electronApp.evaluate(({ ipcMain }, people) => {
    ipcMain.removeHandler("media:list-person-tags-with-face-counts");
    ipcMain.handle("media:list-person-tags-with-face-counts", () => people);
  }, PEOPLE);
  await sidebarButton(mainWindow, "People").click();
  await expect(mainPanel(mainWindow).getByText("Grandpa Joe")).toBeVisible();
  await waitForNoSpinner(mainPanel(mainWindow));
  await capture(mainWindow, "47-people-1024", { size: SMALL_VIEWPORT });
});
