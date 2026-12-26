import fs from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { FOLDER_STATUS_JOBS } from "../../src/shared/folder-status";
import { expect, test } from "../e2e/fixtures/app-fixture";
import { chooseDashboardLayout } from "../e2e/fixtures/dashboard-layout";
import { mainDesktopSidebar } from "../e2e/fixtures/desktop-sidebar";
import { E2E_MEDIA_MIXED_DIR } from "../e2e/fixtures/e2e-media-mixed-library";
import { SMALL_VIEWPORT } from "../e2e/fixtures/visual-capture";
import {
  capture,
  captureBothSizes,
  dismissScanCard,
  mainPanel,
  prepareWindow,
  refreshPipelineStrip,
  sidebarButton,
  waitForNoSpinner,
  waitForPipelineStrip,
} from "./capture-helpers";
import { FOLDER_STATES_WITH_ALL_FAILED } from "./folder-state-reports";
import {
  changeSettings,
  mockPeople,
  openRootDashboard,
  openVisualLibrary,
  selectFolder,
  showTreeStart,
} from "./visual-library-steps";

async function expandFaceCard(page: Page): Promise<void> {
  const faceCard = mainPanel(page).locator("section", {
    has: page.getByRole("heading", { name: "Face detection and recognition" }),
  });
  await faceCard.last().getByRole("button", { name: "Expand details" }).click();
  await expect(faceCard.last().getByText("With tagged faces").first()).toBeVisible();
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

/** Scrolls the dashboard 200px down (or to its end) and fully right, at the small size. */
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
      return { top: pane.scrollTop, end: pane.scrollHeight - pane.clientHeight };
    });
  expect(position.top).toBeGreaterThan(0);
  expect(Math.abs(position.top - Math.min(200, position.end))).toBeLessThanOrEqual(1);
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
  // Failed files count as processed, so all three jobs are done and one names its failed files.
  await expect(strip.locator('[data-status="done"]')).toHaveCount(3);
  await expect(strip.locator("[data-failed-count]")).toHaveText("3 failed");
  await capture(mainWindow, "35-strip-failed");
});

test("tree with all six jobs", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await changeSettings(mainWindow, { folderScanning: { folderStatusJobs: [...FOLDER_STATUS_JOBS] } });
  await waitForNoSpinner(mainDesktopSidebar(mainWindow));
  await selectFolder(mainWindow, library.inProgress);
  await waitForPipelineStrip(mainWindow);
  await capture(mainWindow, "104-tree-extra-jobs");

  // Speech to text shows only for a folder with videos.
  fs.copyFileSync(path.join(E2E_MEDIA_MIXED_DIR, "media-2.mp4"), path.join(library.inProgress, "Lake.mp4"));
  await sidebarButton(mainWindow, path.basename(library.done)).click();
  await sidebarButton(mainWindow, path.basename(library.inProgress)).click();
  await expect(mainPanel(mainWindow).getByText("Lake.mp4")).toBeAttached({ timeout: 60_000 });
  await dismissScanCard(mainWindow);
  await showTreeStart(mainWindow);
  const strip = await refreshPipelineStrip(mainWindow);
  await expect(strip.locator("[data-status]")).toHaveCount(FOLDER_STATUS_JOBS.length);
  await captureBothSizes(mainWindow, "106-strip-extra-jobs");
});

test("folder status setting", async ({ mainWindow }) => {
  await sidebarButton(mainWindow, "Settings").click();
  const panel = mainPanel(mainWindow);
  await panel.getByText("Folder scanning, file metadata and Geo-location", { exact: true }).click();
  const jobs = panel.getByRole("group", { name: "Counts toward folder status" });
  await expect(jobs).toBeVisible();
  for (const [name, size] of [
    ["105-folder-status-setting", undefined],
    ["105-folder-status-setting-small", SMALL_VIEWPORT],
  ] as const) {
    if (size) await mainWindow.setViewportSize(size);
    await jobs.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await capture(mainWindow, name, { size });
  }
});

test("a folder where every file failed", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow, FOLDER_STATES_WITH_ALL_FAILED);
  await selectFolder(mainWindow, library.notStarted);
  const strip = await refreshPipelineStrip(mainWindow);
  await expect(strip.locator('[data-status="failed"]')).toHaveCount(3);
  await capture(mainWindow, "67-tree-all-failed");
});

test("dashboard states", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await openRootDashboard(mainWindow, library);
  await expandFaceCard(mainWindow);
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

test("classic dashboard", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await chooseDashboardLayout(mainWindow, "Classic");
  await openRootDashboard(mainWindow, library);
  await expandFaceCard(mainWindow);
  await capture(mainWindow, "62-dashboard-classic", { tall: true });
  await openDashboardTab(mainWindow, "Subfolders");
  await capture(mainWindow, "63-subfolders-classic", { tall: true });
  // Not part of a comparison: they show the two corrections in the classic layout.
  await openDashboardTab(mainWindow, "Face detection");
  await capture(mainWindow, "64-face-classic", { tall: true });
  await scrollDashboardTable(mainWindow);
  await capture(mainWindow, "65-face-classic-1024", { size: SMALL_VIEWPORT });
});

test("settings and people at the small size", async ({ electronApp, mainWindow }) => {
  await sidebarButton(mainWindow, "Settings").click();
  await expect(mainPanel(mainWindow).getByRole("checkbox", { name: "Hide advanced settings" })).toBeVisible();
  await capture(mainWindow, "46-settings-1024", { size: SMALL_VIEWPORT });

  await mockPeople(electronApp);
  await sidebarButton(mainWindow, "People").click();
  await expect(mainPanel(mainWindow).getByText("Grandpa Joe")).toBeVisible();
  await waitForNoSpinner(mainPanel(mainWindow));
  await capture(mainWindow, "47-people-1024", { size: SMALL_VIEWPORT });
});
