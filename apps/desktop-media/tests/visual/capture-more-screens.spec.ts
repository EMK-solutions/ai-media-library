import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import type { PipelineQueueSnapshot } from "../../src/shared/pipeline-types";
import { expect, test } from "../e2e/fixtures/app-fixture";
import { capture, mainPanel, prepareWindow, sidebarButton, waitForNoSpinner } from "./capture-helpers";
import { dockStatesSnapshot } from "./dock-snapshot";
import { FACE_PHOTO, mockDocuments, mockSmartAlbumItems, mockTaggedFace } from "./mock-library-content";
import type { VisualLibrary } from "./visual-library";
import {
  mockPeople,
  openRootDashboard,
  openVisualLibrary,
  PEOPLE,
  selectFolder,
  showTreeStart,
} from "./visual-library-steps";

/** Leaves the element and comes back with the Tab key, so it shows the keyboard focus mark. */
async function focusWithKeyboard(page: Page, target: Locator): Promise<void> {
  await target.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(target).not.toBeFocused();
  await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
  expect(await target.evaluate((element) => element.matches(":focus-visible"))).toBe(true);
}

/** Creates an album with three photos of different folders. */
async function createAlbum(page: Page, library: VisualLibrary, title: string): Promise<void> {
  const photos = [
    path.join(library.inProgress, "20210721_172049.jpg"),
    path.join(library.done, "20200821_101037.jpg"),
    path.join(library.longName, "20210724_074059.jpg"),
  ];
  await page.evaluate(
    async ({ albumTitle, paths }) => {
      const items = await window.desktopApi.getMediaItemsByPaths(paths);
      const album = await window.desktopApi.createAlbum(albumTitle);
      await window.desktopApi.addMediaItemsToAlbum(album.id, paths.map((photo) => items[photo]!.id));
    },
    { albumTitle: title, paths: photos },
  );
}

test.beforeEach(async ({ mainWindow }) => {
  test.setTimeout(600_000);
  await prepareWindow(mainWindow);
});

test("documents", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await mockDocuments(electronApp, library);
  await sidebarButton(mainWindow, "Documents").click();
  await sidebarButton(mainWindow, "Invoices & Receipts").click();
  // The help wizard opens on the first visit and covers the page.
  const closeGuide = mainWindow.getByRole("button", { name: "Close guide" });
  await closeGuide.click();
  await expect(closeGuide).toBeHidden();
  await expect(mainPanel(mainWindow).locator("tbody tr")).toHaveCount(12);
  await capture(mainWindow, "48-documents-rows", { size: { width: 1600, height: 1600 } });
});

test("rotation review", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await openRootDashboard(mainWindow, library);
  await mainWindow.getByRole("button", { name: "View wrongly rotated images" }).click();
  const panel = mainPanel(mainWindow);
  await expect(panel.locator("article")).toHaveCount(6);
  await expect(panel.getByRole("button", { name: "Save", exact: true })).toHaveCount(6, { timeout: 60_000 });
  await capture(mainWindow, "49-rotation-review", { tall: true });
});

test("duplicates", async ({ electronApp, mainWindow }) => {
  await openVisualLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, "Insights").click();
  await sidebarButton(mainWindow, "Duplicate files").click();
  const panel = mainPanel(mainWindow);
  await expect(panel.locator("tbody").getByText("2023 Winter").first()).toBeVisible({ timeout: 60_000 });
  await waitForNoSpinner(panel);
  await capture(mainWindow, "50-duplicates-found");
});

test("dock states", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await selectFolder(mainWindow, library.done);
  await mainWindow.evaluate(async (payload: PipelineQueueSnapshot) => {
    await window.desktopApi.pipelines.e2ePushQueueSnapshot(payload);
  }, dockStatesSnapshot(library));
  const queue = mainWindow.getByLabel("Pipeline queue");
  const expand = mainWindow.getByRole("button", { name: "Expand background operations panel" });
  if (await expand.isVisible()) await expand.click();
  await expect(queue.getByText("Queued (2)")).toBeVisible();
  await queue.getByRole("button", { name: "Completed (1)" }).click();
  // The dock is lower than its content, so one picture shows its start and one its end.
  await queue.evaluate((element) => element.parentElement!.scrollTo({ top: 0 }));
  await capture(mainWindow, "51-dock-states");
  await queue.evaluate((element) => element.parentElement!.scrollTo({ top: element.scrollHeight }));
  await expect(queue.getByText("Failed", { exact: true })).toBeInViewport();
  await capture(mainWindow, "51-dock-states-end");
});

test("keyboard focus", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await openRootDashboard(mainWindow, library);

  await focusWithKeyboard(mainWindow, sidebarButton(mainWindow, "People"));
  await capture(mainWindow, "52-focus-sidebar");
  await focusWithKeyboard(mainWindow, sidebarButton(mainWindow, "2023 Winter"));
  await showTreeStart(mainWindow);
  await capture(mainWindow, "53-focus-tree-row");
  await focusWithKeyboard(mainWindow, mainWindow.getByRole("button", { name: "About Geo-location" }));
  await capture(mainWindow, "54-focus-card-button");
  // Tab reaches the open tab only. The arrow keys move on and open the next one.
  await focusWithKeyboard(mainWindow, mainWindow.getByRole("tab", { selected: true }).first());
  await mainWindow.keyboard.press("ArrowRight");
  await expect(mainWindow.getByRole("tab", { name: "Subfolders", exact: true })).toBeFocused();
  await capture(mainWindow, "55-focus-tab");
});

test("help dialogs", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await mockPeople(electronApp);
  await openRootDashboard(mainWindow, library);
  await mainWindow.getByRole("button", { name: "About Geo-location" }).click();
  await expect(mainWindow.getByText("What this pipeline helps with")).toBeVisible();
  await capture(mainWindow, "56-pipeline-help");
  await mainWindow.getByRole("button", { name: "Close guide" }).click();

  await sidebarButton(mainWindow, "People").click();
  await expect(mainPanel(mainWindow).getByText("Grandpa Joe")).toBeVisible();
  await mainWindow.getByRole("button", { name: "People & faces overview" }).click();
  const closeGuide = mainWindow.getByRole("button", { name: "Close guide" });
  await expect(closeGuide).toBeVisible();
  await capture(mainWindow, "57-people-help");
  await closeGuide.click();

  await sidebarButton(mainWindow, "Settings").click();
  await mainWindow.getByRole("button", { name: "AI models & licenses" }).click();
  await expect(mainWindow.getByRole("dialog", { name: "AI models and licenses" })).toBeVisible();
  await capture(mainWindow, "58-models-sheet");
});

test("viewer with a selected face", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await mockPeople(electronApp);
  await mockTaggedFace(electronApp);
  await selectFolder(mainWindow, library.done);
  await mainPanel(mainWindow).locator(`img[alt*="${FACE_PHOTO}"]`).locator("xpath=../..").click();
  await expect(mainWindow.locator(".media-swiper-theme")).toBeVisible();
  await mainWindow.getByRole("button", { name: "Show info" }).click();
  await mainWindow.getByRole("tab", { name: /^Face tags/ }).click();
  await mainWindow.getByRole("img", { name: "Face #1" }).click();
  await capture(mainWindow, "59-viewer-face-selected");
});

test("albums with content", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await mockPeople(electronApp);
  await mockSmartAlbumItems(electronApp, library);
  const title = "Summer by the water";
  await createAlbum(mainWindow, library, title);
  const panel = mainPanel(mainWindow);
  await sidebarButton(mainWindow, "Albums").click();
  await panel.getByRole("button", { name: title }).click();
  await expect(panel.getByRole("heading", { name: title })).toBeVisible();
  await expect(panel.locator("img[alt]")).toHaveCount(3);
  await capture(mainWindow, "60-album-with-items");

  await sidebarButton(mainWindow, "SMART ALBUMS").click();
  await sidebarButton(mainWindow, "Best of Person / People").click();
  await panel.getByRole("button", { name: PEOPLE[0]!.label, exact: true }).click();
  await panel.getByRole("button", { name: "More filters" }).click();
  await expect(panel.getByText("AI search prompt (optional)")).toBeVisible();
  await expect(panel.locator("img[alt]")).toHaveCount(6);
  await waitForNoSpinner(panel);
  await capture(mainWindow, "61-smart-album-filters");
});
