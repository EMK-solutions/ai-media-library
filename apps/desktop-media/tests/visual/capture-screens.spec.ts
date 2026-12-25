import path from "node:path";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import type { PipelineQueueSnapshot } from "../../src/shared/pipeline-types";
import { expect, test } from "../e2e/fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainDesktopSidebar } from "../e2e/fixtures/desktop-sidebar";
import { E2E_PHOTOS_DIR, openE2ePhotoLibrary, openFirstPhotoInViewer } from "../e2e/fixtures/e2e-photos-library";
import { captureScreen, VISUAL_VIEWPORT } from "../e2e/fixtures/visual-capture";

function requiredOutDir(): string {
  const value = process.env.EMK_VISUAL_OUT_DIR?.trim();
  if (!value) throw new Error("Set EMK_VISUAL_OUT_DIR to an absolute folder path");
  return value;
}

const outDir = requiredOutDir();
const PERSON = "Alex Sample";

function capture(page: Page, name: string, options?: { tall?: boolean }): Promise<void> {
  return captureScreen(page, outDir, name, options);
}

function sidebarButton(page: Page, name: string): Locator {
  return mainDesktopSidebar(page).getByRole("button", { name, exact: true });
}

function mainPanel(page: Page): Locator {
  return page.locator("main.main-panel");
}

async function openScannedPhotoLibrary(electronApp: ElectronApplication, page: Page): Promise<void> {
  await openE2ePhotoLibrary(electronApp, page);
  await page.evaluate(async (folderPath) => {
    await window.desktopApi.scanFolderMetadata({ folderPath, recursive: true });
    // Coverage read while the scan ran is cached and would stay at zero images.
    await window.desktopApi.invalidateFolderAiSummaryCache([folderPath]);
  }, E2E_PHOTOS_DIR);
  // The grid can have read dates and ratings before the scan wrote them, so select the folder again.
  await clickSidebarLibraryRoot(page, E2E_PHOTOS_DIR);
  await expect(mainPanel(page).locator("img[alt]").first()).toBeVisible();
  // One photo has a three star rating. Its badge shows that the metadata has arrived.
  await expect(mainPanel(page).getByText("3", { exact: true })).toBeVisible({ timeout: 60_000 });
  await waitForPipelineStrip(page);
  await dismissScanCard(page);
}

/**
 * The progress dock keeps the scan card only when that scan changed the catalog, and which scan
 * does so differs between runs. Screen 33 covers the dock, so the card is closed here.
 */
async function dismissScanCard(page: Page): Promise<void> {
  await page.waitForTimeout(1_000);
  const close = page.getByRole("button", { name: "Close metadata scan status" });
  if (await close.isVisible()) await close.click();
  await expect(page.getByRole("region", { name: "Background operations idle" })).toBeAttached();
}

/** The status chips above the grid are neutral until the coverage query returns. */
async function waitForPipelineStrip(page: Page): Promise<void> {
  const strip = mainPanel(page).locator("[aria-busy]", { hasText: "Dashboard" });
  await strip.getByRole("button", { name: "Refresh" }).click();
  await expect(strip).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });
  await expect(strip.locator(".text-destructive").first()).toBeVisible({ timeout: 60_000 });
}

async function openRootFolderMenu(page: Page): Promise<Locator> {
  await sidebarButton(page, path.normalize(E2E_PHOTOS_DIR)).click({ button: "right" });
  const menu = page.locator("[data-sidebar-tree-menu][role='menu']").first();
  await expect(menu).toBeVisible();
  return menu;
}

async function openAllDetails(scope: Locator): Promise<void> {
  await scope.locator("details").evaluateAll((elements) => {
    for (const element of elements) (element as HTMLDetailsElement).open = true;
  });
}

test.beforeEach(async ({ mainWindow }) => {
  test.setTimeout(600_000);
  await mainWindow.setViewportSize(VISUAL_VIEWPORT);
  // The app reads its settings 50ms after start and then replaces the library list with the stored
  // one, so a folder added before that disappears again. The second read returns after the app's.
  await mainWindow.waitForTimeout(500);
  await mainWindow.evaluate(async () => {
    await window.desktopApi.getSettings();
  });
});

test.describe("first launch", () => {
  test.use({ e2eAllowAutoProductIntro: true });

  test("welcome", async ({ mainWindow }) => {
    await expect(mainWindow.getByRole("heading", { name: "Welcome to AI Media Library" })).toBeVisible();
    await capture(mainWindow, "01-welcome");
  });
});

test("no library", async ({ mainWindow }) => {
  await expect(mainWindow.getByRole("button", { name: "Add library folder" }).first()).toBeVisible();
  await capture(mainWindow, "02-empty");
});

test("folders and viewer", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  await capture(mainWindow, "03-folders-grid");

  await mainWindow.getByRole("button", { name: "List view" }).click();
  await capture(mainWindow, "04-folders-list");
  await mainWindow.getByRole("button", { name: "Grid view" }).click();

  await mainWindow.getByTestId("desktop-quick-filters-trigger").click();
  await expect(mainWindow.getByTestId("desktop-quick-filters-menu")).toBeVisible();
  await capture(mainWindow, "05-quick-filters");
  await mainWindow.getByTestId("desktop-quick-filters-trigger").click();

  const moreActions = mainWindow.getByRole("button", { name: "More actions" });
  await moreActions.click();
  await capture(mainWindow, "06-more-actions");
  await moreActions.click();

  const aiSearch = mainWindow.locator('button[title="Open AI search"]');
  await aiSearch.click();
  await capture(mainWindow, "07-ai-search");

  await openRootFolderMenu(mainWindow);
  await capture(mainWindow, "08-folder-menu");
  await mainWindow.keyboard.press("Escape");

  await mainWindow.getByRole("button", { name: "Collapse", exact: true }).click();
  await capture(mainWindow, "09-sidebar-collapsed");
  await mainWindow.getByRole("button", { name: "Expand", exact: true }).click();

  await openFirstPhotoInViewer(mainWindow);
  await capture(mainWindow, "10-viewer");

  await mainWindow.getByRole("button", { name: "Show info" }).click();
  await expect(mainWindow.locator(".desktop-info-section-title", { hasText: "Image file data" })).toBeVisible();
  await openAllDetails(mainWindow.locator("body"));
  await capture(mainWindow, "11-viewer-info");

  await mainWindow.getByRole("button", { name: "Face tags", exact: true }).click();
  await capture(mainWindow, "12-viewer-face-tags");
});

test("folder dashboard", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  const menu = await openRootFolderMenu(mainWindow);
  await menu.getByRole("menuitem", { name: "Dashboard", exact: true }).click();
  await expect(mainWindow.getByRole("heading", { name: /^Folder (tree )?analysis summary$/ })).toBeVisible();
  // The cards render with placeholders first and fill in when the coverage queries return.
  await expect(mainPanel(mainWindow).getByText("Location extracted")).toBeVisible({ timeout: 60_000 });
  await expect(mainPanel(mainWindow).getByText("No images", { exact: true })).toHaveCount(0, { timeout: 60_000 });
  await expect(mainPanel(mainWindow).locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
  await dismissScanCard(mainWindow);
  await capture(mainWindow, "13-summary", { tall: true });

  const tabs = [
    ["14-summary-subfolders", "Subfolders"],
    ["15-summary-face", "Face detection"],
    ["16-summary-speech", "Speech to text"],
    ["17-summary-geo", "Geo-location"],
  ] as const;
  for (const [name, tab] of tabs) {
    await mainWindow.getByRole("tab", { name: tab }).click();
    await expect(mainWindow.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
    await expect(mainPanel(mainWindow).locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
    await capture(mainWindow, name, { tall: true });
  }
});

test("people", async ({ electronApp, mainWindow }) => {
  // A person without tags is deleted at once, so report usage to get the confirm dialog.
  await electronApp.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("media:get-person-tag-delete-usage");
    ipcMain.handle("media:get-person-tag-delete-usage", (_event, tagId: string) => ({
      tagId,
      label: "Alex Sample",
      faceCount: 3,
      mediaItemCount: 2,
    }));
  });
  await sidebarButton(mainWindow, "People").click();
  await mainWindow.getByRole("button", { name: "Add person" }).click();
  await capture(mainWindow, "18-people-add");

  await mainWindow.getByPlaceholder("Name", { exact: true }).fill(PERSON);
  await mainWindow.getByPlaceholder("YYYY-MM-DD").fill("2000-01-02");
  await mainWindow.getByRole("button", { name: "Save", exact: true }).click();
  const editName = mainWindow.getByRole("button", { name: `Edit name: ${PERSON}` });
  await expect(editName).toBeVisible();
  await capture(mainWindow, "19-people-list");

  await editName.click();
  await capture(mainWindow, "20-people-edit");

  // The delete button only exists while the row is being edited.
  await mainWindow.getByRole("button", { name: `Delete person: ${PERSON}` }).click();
  const dialog = mainWindow.locator("div.fixed").filter({ hasText: "This removes the person" });
  await expect(dialog).toBeVisible();
  await capture(mainWindow, "21-people-delete-dialog");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await mainWindow.getByRole("button", { name: "Cancel", exact: true }).click();

  const tabs = [
    ["22-people-tagged", "Tagged faces"],
    ["23-people-untagged", "Untagged faces"],
    ["24-people-groups", "People groups"],
  ] as const;
  for (const [name, tab] of tabs) {
    await mainPanel(mainWindow).getByRole("button", { name: tab, exact: true }).click();
    await expect(mainPanel(mainWindow).locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
    await capture(mainWindow, name);
  }
});

test("albums and documents", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, "Albums").click();
  await expect(mainPanel(mainWindow).getByRole("heading", { name: "Albums" })).toBeVisible();
  await capture(mainWindow, "25-albums");

  const newTitle = mainWindow.getByPlaceholder("New album title");
  if (!(await newTitle.isVisible())) {
    await mainPanel(mainWindow).getByRole("button", { name: "Create album" }).click();
  }
  await newTitle.fill("Sample album");
  await mainWindow.getByRole("button", { name: "Create", exact: true }).click();
  await expect(mainWindow.getByText("This album is empty.").first()).toBeVisible();
  await capture(mainWindow, "26-album-detail");

  await sidebarButton(mainWindow, "SMART ALBUMS").click();
  await sidebarButton(mainWindow, "Best of Year").click();
  await expect(mainPanel(mainWindow).locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
  await capture(mainWindow, "27-smart-album-year");

  await sidebarButton(mainWindow, "Documents").click();
  await sidebarButton(mainWindow, "Invoices & Receipts").click();
  await expect(mainPanel(mainWindow).getByRole("heading", { name: "Invoices & Receipts" })).toBeVisible();
  // The help wizard opens on the first visit and covers the page.
  const closeGuide = mainWindow.getByRole("button", { name: "Close guide" });
  await closeGuide.click();
  await expect(closeGuide).toBeHidden();
  await capture(mainWindow, "28-documents");
});

test("insights", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, "Insights").click();
  await sidebarButton(mainWindow, "Folder analysis status").click();
  await mainPanel(mainWindow).getByRole("button", { name: "Back to images", exact: true }).click();
  await capture(mainWindow, "29-insights-hub");
});

test("duplicate files", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, "Insights").click();
  await sidebarButton(mainWindow, "Duplicate files").click();
  await expect(mainWindow.getByRole("heading", { name: /Duplicates in folder/ })).toBeVisible();
  await expect(mainPanel(mainWindow).locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
  await capture(mainWindow, "30-duplicates");
});

test("settings", async ({ mainWindow }) => {
  await sidebarButton(mainWindow, "Settings").click();
  const hideAdvanced = mainPanel(mainWindow).getByRole("checkbox", { name: "Hide advanced settings" });
  await expect(hideAdvanced).toBeVisible();
  await capture(mainWindow, "31-settings");

  if (await hideAdvanced.isChecked()) await hideAdvanced.uncheck();
  await openAllDetails(mainPanel(mainWindow));
  await capture(mainWindow, "32-settings-open", { tall: true });
});

test("progress dock", async ({ mainWindow }) => {
  await expect(mainWindow.getByRole("button", { name: "Add library folder" }).first()).toBeVisible();
  const startedAt = Date.now();
  const snapshot: PipelineQueueSnapshot = {
    running: [
      {
        bundleId: "visual-running-bundle",
        displayName: "Visual semantic index",
        state: "running",
        jobs: [
          {
            jobId: "visual-running-job",
            pipelineId: "semantic-index",
            params: { folderPath: E2E_PHOTOS_DIR, recursive: true },
            state: "running",
            progress: {
              phase: "indexing",
              processed: 3,
              total: 10,
              message: null,
              details: null,
              lastUpdatedAt: startedAt,
            },
            error: null,
            startedAt,
            finishedAt: null,
          },
        ],
        enqueuedAt: startedAt,
        startedAt,
        finishedAt: null,
      },
    ],
    queued: [],
    recent: [],
  };
  await mainWindow.evaluate(async (payload: PipelineQueueSnapshot) => {
    await window.desktopApi.pipelines.e2ePushQueueSnapshot(payload);
  }, snapshot);
  await expect(mainWindow.getByRole("region", { name: /Background operations/i })).toBeVisible();
  const expand = mainWindow.getByRole("button", { name: "Expand background operations panel" });
  if (await expand.isVisible()) await expand.click();
  await capture(mainWindow, "33-progress-dock");
});
