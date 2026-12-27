import path from "node:path";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import type { PipelineQueueSnapshot } from "../../src/shared/pipeline-types";
import { expect, test } from "../e2e/fixtures/app-fixture";
import { clickSidebarLibraryRoot, hideSidebar, setSidebarLayout, showSidebar } from "../e2e/fixtures/desktop-sidebar";
import { E2E_PHOTOS_DIR, openE2ePhotoLibrary, openFirstPhotoInViewer } from "../e2e/fixtures/e2e-photos-library";
import { mockFolderDialog } from "../e2e/fixtures/mock-dialog";
import { SMALL_VIEWPORT } from "../e2e/fixtures/visual-capture";
import {
  capture,
  captureBothSizes,
  dismissScanCard,
  mainPanel,
  openAllDetails,
  pageBar,
  pageTitle,
  prepareWindow,
  sidebarButton,
  waitForPipelineStrip,
} from "./capture-helpers";
import { createPanelFolders } from "./panel-folders";
import { openRootDashboard, openVisualLibrary, selectFolder } from "./visual-library-steps";

const PERSON = "Alex Sample";
/** 1024 x 720 at 150% zoom. */
const ZOOM_150 = { width: 683, height: 480 };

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

async function openRootFolderMenu(page: Page): Promise<Locator> {
  await sidebarButton(page, path.normalize(E2E_PHOTOS_DIR)).click({ button: "right" });
  const menu = page.locator("[data-sidebar-tree-menu][role='menu']").first();
  await expect(menu).toBeVisible();
  return menu;
}

test.beforeEach(async ({ mainWindow }) => {
  test.setTimeout(600_000);
  await prepareWindow(mainWindow);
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

  await setSidebarLayout(mainWindow, "Icons only");
  await capture(mainWindow, "09-sidebar-collapsed");
  await setSidebarLayout(mainWindow, "Expanded");

  await mainPanel(mainWindow).locator("img[alt]").first().hover({ force: true });
  await mainPanel(mainWindow).getByTitle("Open media item actions").first().click();
  const photoMenu = mainWindow.getByRole("menu").filter({ hasText: "Albums" });
  await photoMenu.getByText("Albums", { exact: true }).click();
  await expect(photoMenu.getByRole("textbox")).toBeVisible();
  await capture(mainWindow, "66-photo-menu");
  await mainWindow.keyboard.press("Escape");

  await openFirstPhotoInViewer(mainWindow);
  await capture(mainWindow, "10-viewer");

  await mainWindow.getByRole("button", { name: "Show info" }).click();
  await expect(mainWindow.locator(".desktop-info-section-title", { hasText: "Image file data" })).toBeVisible();
  await openAllDetails(mainWindow.locator("body"));
  await capture(mainWindow, "11-viewer-info");

  await mainWindow.getByRole("tab", { name: "Face tags", exact: true }).click();
  await capture(mainWindow, "12-viewer-face-tags");
});

test("folder dashboard", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  const menu = await openRootFolderMenu(mainWindow);
  await menu.getByRole("menuitem", { name: "Dashboard", exact: true }).click();
  await expect(pageTitle(mainWindow, `Folder analysis: ${path.basename(E2E_PHOTOS_DIR)}`)).toBeVisible();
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
  const dialog = mainWindow.getByRole("dialog", { name: "Delete Alex Sample ?" });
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
    await mainPanel(mainWindow).getByRole("tab", { name: tab, exact: true }).click();
    await expect(mainPanel(mainWindow).locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
    await capture(mainWindow, name);
  }
});

test("albums and documents", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, "Albums").click();
  await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
  await capture(mainWindow, "25-albums");

  const newTitle = mainWindow.getByPlaceholder("New album title");
  if (!(await newTitle.isVisible())) {
    await pageBar(mainWindow).getByRole("button", { name: "Create album" }).click();
  }
  await newTitle.fill("Sample album");
  await mainWindow.getByRole("button", { name: "Create", exact: true }).click();
  await expect(mainWindow.getByText("This album is empty.").first()).toBeVisible();
  await capture(mainWindow, "26-album-detail");

  await sidebarButton(mainWindow, "SMART ALBUMS").click();
  await sidebarButton(mainWindow, "Best of Year").click();
  await expect(mainPanel(mainWindow).locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
  await capture(mainWindow, "27-smart-album-year");

  await sidebarButton(mainWindow, "Invoices & Receipts").click();
  await expect(pageTitle(mainWindow, "Invoices & Receipts")).toBeVisible();
  // The help wizard opens on the first visit and covers the page.
  const closeGuide = mainWindow.getByRole("button", { name: "Close guide" });
  await closeGuide.click();
  await expect(closeGuide).toBeHidden();
  await capture(mainWindow, "28-documents");
});

test("insights", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, "Folder analysis status").click();
  await pageBar(mainWindow).getByRole("button", { name: "Back to images", exact: true }).click();
  await capture(mainWindow, "29-insights-hub");
});

test("duplicate files", async ({ electronApp, mainWindow }) => {
  await openScannedPhotoLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, "Duplicate files").click();
  await expect(pageTitle(mainWindow, /^Duplicate files: /)).toBeVisible();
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

test("navigation panel", async ({ electronApp, mainWindow }) => {
  const { roots, deepPath } = createPanelFolders();
  for (const root of roots) {
    await mockFolderDialog(electronApp, root);
    await sidebarButton(mainWindow, "Add library folder").click();
    await expect(sidebarButton(mainWindow, root)).toBeVisible();
  }
  await sidebarButton(mainWindow, deepPath[0]!).click();
  for (const folder of deepPath.slice(1)) await sidebarButton(mainWindow, path.basename(folder)).click();
  await expect(mainPanel(mainWindow).locator("img[alt]").first()).toBeVisible({ timeout: 60_000 });
  await dismissScanCard(mainWindow);
  await captureBothSizes(mainWindow, "110-panel-tree", { hover: sidebarButton(mainWindow, "Europe") });
  await capture(mainWindow, "117-frame-2560", { size: { width: 2560, height: 1200 } });

  await sidebarButton(mainWindow, "Sidebar display").click();
  await expect(mainWindow.getByRole("menu")).toBeVisible();
  await captureBothSizes(mainWindow, "115-panel-display-menu");
  await mainWindow.keyboard.press("Escape");
  await setSidebarLayout(mainWindow, "Icons only");
  await captureBothSizes(mainWindow, "112-panel-icons");
  await setSidebarLayout(mainWindow, "Expanded");
  await hideSidebar(mainWindow);
  await captureBothSizes(mainWindow, "113-panel-hidden");
  await showSidebar(mainWindow);

  const toggleFloating = async (): Promise<void> => {
    await sidebarButton(mainWindow, "Sidebar display").click();
    await mainWindow.getByRole("menuitemcheckbox", { name: "Float over the page" }).click();
    await expect(mainWindow.getByRole("menu")).toHaveCount(0);
  };
  await toggleFloating();
  await captureBothSizes(mainWindow, "114-panel-floating");
  await toggleFloating();

  await sidebarButton(mainWindow, "Collapse Folders").click();
  await mainWindow.evaluate(async () => {
    await window.desktopApi.createAlbum("Grandma turns 80");
    await window.desktopApi.createAlbum("Summer by the water");
  });
  const openAlbum = async (title: string): Promise<void> => {
    await mainPanel(mainWindow).getByRole("button", { name: title }).click();
    await expect(pageTitle(mainWindow, title)).toBeVisible();
  };
  await sidebarButton(mainWindow, "Albums").click();
  await openAlbum("Grandma turns 80");
  await sidebarButton(mainWindow, "ALL ALBUMS").click();
  await openAlbum("Summer by the water");
  await sidebarButton(mainWindow, "RECENT").click();
  await captureBothSizes(mainWindow, "111-panel-albums");

  await sidebarButton(mainWindow, "Folder analysis status").click();
  await expect(pageTitle(mainWindow, "Folder analysis status")).toBeVisible();
  await captureBothSizes(mainWindow, "116-panel-insights");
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

test("top bar", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  const bar = pageBar(mainWindow);
  await selectFolder(mainWindow, library.longName);
  await capture(mainWindow, "128-bar-long-name", { size: SMALL_VIEWPORT });

  await selectFolder(mainWindow, library.done);
  await captureBothSizes(mainWindow, "120-bar-folder");
  await capture(mainWindow, "129-bar-zoom150-folder", { size: ZOOM_150 });
  await bar.getByRole("button", { name: "Open filters" }).click();
  await captureBothSizes(mainWindow, "121-bar-filters");
  await mainWindow.keyboard.press("Escape");
  await bar.getByRole("button", { name: "More actions" }).click();
  await captureBothSizes(mainWindow, "122-bar-more");
  await mainWindow.keyboard.press("Escape");

  await hideSidebar(mainWindow);
  await capture(mainWindow, "125-bar-hidden");
  await showSidebar(mainWindow);
  await setSidebarLayout(mainWindow, "Icons only");
  await capture(mainWindow, "127-bar-icons");
  await setSidebarLayout(mainWindow, "Expanded");

  await openRootDashboard(mainWindow, library);
  await captureBothSizes(mainWindow, "123-bar-dashboard");

  const title = "Summer by the water";
  await mainWindow.evaluate(async (albumTitle) => {
    await window.desktopApi.createAlbum(albumTitle);
  }, title);
  await sidebarButton(mainWindow, "Albums").click();
  await mainPanel(mainWindow).getByRole("button", { name: title }).click();
  await expect(pageTitle(mainWindow, title)).toBeVisible();
  await bar.getByRole("button", { name: "Open filters" }).click();
  await captureBothSizes(mainWindow, "124-bar-album-filters");
  await mainWindow.keyboard.press("Escape");

  await sidebarButton(mainWindow, "People").click();
  await expect(pageTitle(mainWindow, "People")).toBeVisible();
  await capture(mainWindow, "130-bar-zoom150-people", { size: ZOOM_150 });
  await sidebarButton(mainWindow, "Settings").click();
  await expect(pageTitle(mainWindow, "Settings")).toBeVisible();
  await capture(mainWindow, "131-bar-zoom150-settings", { size: ZOOM_150 });

  await selectFolder(mainWindow, library.done);
  await sidebarButton(mainWindow, "Sidebar display").click();
  await mainWindow.getByRole("menuitemcheckbox", { name: "Float over the page" }).click();
  await expect(mainWindow.getByRole("menu")).toHaveCount(0);
  await capture(mainWindow, "126-bar-floating");
});
