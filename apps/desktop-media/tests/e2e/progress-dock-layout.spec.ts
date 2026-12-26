import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { PIPELINE_IPC_CHANNELS } from "../../src/shared/pipeline-ipc";
import type { BundleView, PipelineQueueSnapshot } from "../../src/shared/pipeline-types";
import { expect, test } from "./fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainPanel, pageBar, pageTitle, sidebarButton } from "./fixtures/desktop-sidebar";
import { addLibrary, waitForStoredSettings } from "./fixtures/navigation-rules-helpers";
import { createTestImageFolder, E2E_JPEG_VARIANTS_BASE64, removeTestImageFolder } from "./fixtures/test-images";

/** The page ends above the "Background operations" dock, so its last row can be scrolled into view. */

const WINDOW_SIZES = [
  { width: 1280, height: 800 },
  { width: 1024, height: 720 },
];
const PHOTO_COUNT = E2E_JPEG_VARIANTS_BASE64.length;

let folder: string;

test.beforeAll(() => {
  folder = createTestImageFolder(PHOTO_COUNT);
});

test.afterAll(() => {
  removeTestImageFolder(folder);
});

test.beforeEach(async ({ electronApp, mainWindow }) => {
  await waitForStoredSettings(mainWindow);
  await addLibrary(electronApp, mainWindow, folder);
  await clickSidebarLibraryRoot(mainWindow, folder);
  await expect(photos(mainWindow)).toHaveCount(PHOTO_COUNT);
});

const photos = (page: Page): Locator => mainPanel(page).locator("img");
const dock = (page: Page): Locator => page.getByRole("region", { name: "Background operations", exact: true });

function runningBundle(index: number): BundleView {
  const now = Date.now();
  return {
    bundleId: `layout-${index}`,
    displayName: `Layout job ${index}`,
    state: "running",
    enqueuedAt: now,
    startedAt: now,
    finishedAt: null,
    jobs: [
      {
        jobId: `layout-job-${index}`,
        pipelineId: "semantic-index",
        params: {},
        state: "running",
        progress: { phase: null, processed: 1, total: 10, message: null, details: null, lastUpdatedAt: now },
        error: null,
        startedAt: now,
        finishedAt: null,
      },
    ],
  };
}

/** Sends the message of the scheduler, so that the number of running jobs does not depend on timing. */
async function showRunningJobs(app: ElectronApplication, page: Page, count: number): Promise<void> {
  const snapshot: PipelineQueueSnapshot = {
    running: Array.from({ length: count }, (_, index) => runningBundle(index + 1)),
    queued: [],
    recent: [],
  };
  await app.evaluate(
    ({ BrowserWindow }, { channel, payload }) => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channel, payload);
    },
    { channel: PIPELINE_IPC_CHANNELS.queueChanged, payload: snapshot },
  );
  await expect(dock(page).getByText(/^Layout job \d+/)).toHaveCount(count);
}

/** Real jobs send snapshots too, and one of them would replace the jobs of the test. */
async function waitForIdleScheduler(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { running, queued } = await window.desktopApi.pipelines.getSnapshot();
        return running.length + queued.length;
      }),
    )
    .toBe(0);
}

/** Scrolls every pane around the last item to its end. Then no pane and no item may reach under the dock. */
async function expectEndAboveDock(page: Page, lastItem: Locator): Promise<void> {
  await expect(async () => {
    const paneBottoms = await lastItem.evaluate((element) => {
      const panes: HTMLElement[] = [];
      for (let pane = element.parentElement; pane && !pane.matches(".main-panel"); pane = pane.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(pane).overflowY)) panes.push(pane);
      }
      for (const pane of panes) pane.scrollTop = pane.scrollHeight;
      return panes.map((pane) => pane.getBoundingClientRect().bottom);
    });
    const dockBox = (await dock(page).boundingBox())!;
    const itemBox = (await lastItem.boundingBox())!;
    expect(itemBox.y + itemBox.height, "bottom of the last item").toBeLessThanOrEqual(dockBox.y + 0.5);
    expect(paneBottoms.length).toBeGreaterThan(0);
    for (const bottom of paneBottoms) expect(bottom, "bottom of the pane").toBeLessThanOrEqual(dockBox.y + 0.5);
    expect(dockBox.y + dockBox.height).toBeCloseTo(page.viewportSize()!.height, 0);
  }).toPass({ timeout: 5_000 });
  await expect(lastItem).toBeInViewport({ ratio: 1 });
}

/** Checks the open page in both windows with the dock open, growing and collapsed. */
async function expectPageAboveDock(app: ElectronApplication, page: Page, lastItem: Locator): Promise<void> {
  await waitForIdleScheduler(page);
  for (const size of WINDOW_SIZES) {
    await page.setViewportSize(size);
    await test.step(`${size.width}x${size.height}`, async () => {
      await showRunningJobs(app, page, 1);
      await expectEndAboveDock(page, lastItem);
      const heightWithOneJob = (await dock(page).boundingBox())!.height;

      await showRunningJobs(app, page, 4);
      await expectEndAboveDock(page, lastItem);
      expect((await dock(page).boundingBox())!.height).toBeGreaterThan(heightWithOneJob);

      await dock(page).getByRole("button", { name: "Collapse background operations panel" }).click();
      await expectEndAboveDock(page, lastItem);
      await dock(page).getByRole("button", { name: "Expand background operations panel" }).click();
    });
  }
}

test("the photos of a folder end above the dock, in grid and list", async ({ electronApp, mainWindow }) => {
  await expectPageAboveDock(electronApp, mainWindow, photos(mainWindow).last());
  await pageBar(mainWindow).getByRole("button", { name: "List view" }).click();
  await expect(photos(mainWindow)).toHaveCount(PHOTO_COUNT);
  await expectPageAboveDock(electronApp, mainWindow, photos(mainWindow).last());
});

test("the photos of an album end above the dock, in grid and list", async ({ electronApp, mainWindow }) => {
  const title = "Dock layout";
  await expect(async () => {
    const added = await mainWindow.evaluate(
      async ({ folderPath, albumTitle, count }) => {
        const separator = folderPath.includes("\\") ? "\\" : "/";
        const paths = Array.from({ length: count }, (_, i) => `${folderPath}${separator}test-photo-${i + 1}.jpg`);
        const items = await window.desktopApi.getMediaItemsByPaths(paths);
        const ids = paths.flatMap((photo) => items[photo]?.id ?? []);
        if (ids.length < count) return ids.length;
        const album = await window.desktopApi.createAlbum(albumTitle);
        await window.desktopApi.addMediaItemsToAlbum(album.id, ids);
        return ids.length;
      },
      { folderPath: folder, albumTitle: title, count: PHOTO_COUNT },
    );
    expect(added).toBe(PHOTO_COUNT);
  }).toPass({ timeout: 30_000 });

  await sidebarButton(mainWindow, "Albums").click();
  await mainPanel(mainWindow).getByRole("button", { name: title }).click();
  await expect(pageTitle(mainWindow, title)).toBeVisible();
  for (const view of ["Grid view", "List view"]) {
    await pageBar(mainWindow).getByRole("button", { name: view }).click();
    await expect(photos(mainWindow)).toHaveCount(PHOTO_COUNT);
    await expectPageAboveDock(electronApp, mainWindow, photos(mainWindow).last());
  }
});

test("the list of people ends above the dock", async ({ electronApp, mainWindow }) => {
  await mainWindow.evaluate(async () => {
    for (let i = 1; i <= 10; i += 1) await window.desktopApi.createPersonTag(`Person ${i}`);
  });
  await sidebarButton(mainWindow, "People").click();
  const people = mainPanel(mainWindow).getByText(/^Person \d+$/);
  await expect(people).toHaveCount(10);
  await expectPageAboveDock(electronApp, mainWindow, people.last());
});
