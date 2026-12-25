import path from "node:path";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { IPC_CHANNELS, type TvBroadcastStatus } from "../../src/shared/ipc";
import type { PipelineQueueSnapshot } from "../../src/shared/pipeline-types";
import { expect, test } from "../e2e/fixtures/app-fixture";
import { E2E_PHOTOS_DIR, openE2ePhotoLibrary } from "../e2e/fixtures/e2e-photos-library";
import { SMALL_VIEWPORT } from "../e2e/fixtures/visual-capture";
import { capture, mainPanel, openAllDetails, prepareWindow, sidebarButton, waitForNoSpinner } from "./capture-helpers";
import { dockEndedSnapshot, dockStatesSnapshot } from "./dock-snapshot";
import { openVisualLibrary, selectFolder } from "./visual-library-steps";

/** One picture in the normal window and one in the smallest window the design supports. */
async function captureBothSizes(page: Page, name: string): Promise<void> {
  await capture(page, name);
  await capture(page, `${name}-small`, { size: SMALL_VIEWPORT });
}

/** Opens a section and scrolls it to the top, so its options also show in the small window. */
async function openSettingsSection(panel: Locator, title: string): Promise<void> {
  const header = panel.getByText(title, { exact: true });
  await header.click();
  await header.evaluate((element) => element.scrollIntoView({ block: "start" }));
}

async function pushQueue(page: Page, snapshot: PipelineQueueSnapshot): Promise<void> {
  await page.evaluate(async (payload) => {
    await window.desktopApi.pipelines.e2ePushQueueSnapshot(payload);
  }, snapshot);
}

/** Starts no server, so the address on the screen is always the same. */
async function mockTvBroadcast(electronApp: ElectronApplication, folderPath: string): Promise<void> {
  const active: TvBroadcastStatus = {
    active: true,
    folderPath,
    url: "http://192.0.2.10:8787",
    pin: "4821",
    port: 8787,
    lanIp: "192.0.2.10",
    requirePin: true,
  };
  await electronApp.evaluate(
    ({ ipcMain }, { startChannel, status }) => {
      ipcMain.removeHandler(startChannel);
      ipcMain.handle(startChannel, () => ({ ok: true, status }));
    },
    { startChannel: IPC_CHANNELS.tvBroadcastStart, status: active },
  );
}

test.beforeEach(async ({ mainWindow }) => {
  test.setTimeout(600_000);
  await prepareWindow(mainWindow);
});

test.describe("first launch", () => {
  test.use({ e2eAllowAutoProductIntro: true });

  test("welcome slides", async ({ mainWindow }) => {
    await expect(mainWindow.getByRole("dialog", { name: "Welcome to AI Media Library" })).toBeVisible();
    await capture(mainWindow, "78-welcome-small", { size: SMALL_VIEWPORT });
    const next = mainWindow.getByRole("button", { name: "Next" });
    await next.click();
    await captureBothSizes(mainWindow, "79-welcome-text");
    const models = mainWindow.getByRole("button", { name: "Models list" });
    for (let slide = 0; slide < 9 && !(await models.isVisible()); slide += 1) await next.click();
    await models.click();
    await expect(mainWindow.getByRole("dialog", { name: "AI models and licenses" })).toBeVisible();
    await capture(mainWindow, "80-models-over-welcome");
  });
});

test("people help steps", async ({ mainWindow }) => {
  await sidebarButton(mainWindow, "People").click();
  await mainWindow.getByRole("button", { name: "People & faces overview" }).click();
  await mainWindow.getByRole("button", { name: "Next" }).click();
  await captureBothSizes(mainWindow, "81-people-help-steps");
});

test("settings in detail", async ({ mainWindow }) => {
  await sidebarButton(mainWindow, "Settings").click();
  const panel = mainPanel(mainWindow);
  await panel.getByRole("checkbox", { name: "Hide advanced settings" }).uncheck();

  await panel.getByText("Folder scanning, file metadata and Geo-location", { exact: true }).click();
  await panel.getByRole("checkbox", { name: "Detect Country / City from GPS coordinates on folder scan" }).click();
  await panel.getByRole("button", { name: "Toggle description for Extract date(s) from file path" }).click();
  await expect(panel.getByRole("button", { name: "Download", exact: true })).toBeVisible();
  await captureBothSizes(mainWindow, "82-settings-gps-question");
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  await panel.getByText("Folder scanning, file metadata and Geo-location", { exact: true }).click();

  await openSettingsSection(panel, "Analysis and data extraction");
  await captureBothSizes(mainWindow, "83-settings-analysis");
  await panel.getByText("Analysis and data extraction", { exact: true }).click();
  await openSettingsSection(panel, "Video speech to text");
  await captureBothSizes(mainWindow, "84-settings-speech");

  await openAllDetails(panel);
  await capture(mainWindow, "85-settings-all", { size: { width: 1600, height: 9_000 } });
});

test("dock", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await selectFolder(mainWindow, library.done);
  await pushQueue(mainWindow, dockEndedSnapshot(library));
  const expand = mainWindow.getByRole("button", { name: "Expand background operations panel" });
  if (await expand.isVisible()) await expand.click();
  const queue = mainWindow.getByLabel("Pipeline queue");
  await queue.getByRole("button", { name: "Completed (3)" }).click();
  await queue.evaluate((element) => element.parentElement!.scrollTo({ top: 0 }));
  await captureBothSizes(mainWindow, "86-dock-ended");
  await queue.evaluate((element) => element.parentElement!.scrollTo({ top: element.scrollHeight }));
  await capture(mainWindow, "86-dock-ended-end");

  await pushQueue(mainWindow, dockStatesSnapshot(library));
  await mainWindow.getByRole("button", { name: "Collapse background operations panel" }).click();
  await capture(mainWindow, "87-dock-collapsed");
});

test("questions", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await selectFolder(mainWindow, library.done);
  await mockTvBroadcast(electronApp, library.done);
  const tvButton = mainWindow.getByTestId("desktop-tv-broadcast-trigger");
  await tvButton.click();
  await expect(mainWindow.getByRole("dialog", { name: "Broadcast folder to TV" })).toBeVisible();
  await captureBothSizes(mainWindow, "88-tv-start");
  await mainWindow.getByRole("button", { name: "Start broadcast" }).click();
  await expect(mainWindow.getByRole("dialog", { name: "TV broadcast is active" })).toBeVisible();
  await capture(mainWindow, "89-tv-active");
  await mainWindow.getByRole("button", { name: "Got it" }).click();
  await tvButton.click();
  await expect(mainWindow.getByRole("dialog", { name: "Stop TV broadcast?" })).toBeVisible();
  await capture(mainWindow, "90-tv-stop");
  await mainWindow.getByRole("button", { name: "Keep broadcasting" }).click();

  await mainWindow.getByRole("button", { name: "Run pipelines" }).click();
  await expect(mainWindow.getByRole("dialog", { name: "Run pipelines" })).toBeVisible();
  await capture(mainWindow, "91-run-pipelines");
  await mainWindow.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("delete duplicates question", async ({ electronApp, mainWindow }) => {
  await openVisualLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, "Insights").click();
  await sidebarButton(mainWindow, "Duplicate files").click();
  const panel = mainPanel(mainWindow);
  await expect(panel.locator("tbody").getByText("2023 Winter").first()).toBeVisible({ timeout: 60_000 });
  await waitForNoSpinner(panel);
  await panel.getByRole("button", { name: "By file", exact: true }).click();
  await panel.getByRole("checkbox").first().click();
  await panel.getByRole("button", { name: /Delete/ }).first().click();
  await expect(mainWindow.getByRole("dialog", { name: "Delete files?" })).toBeVisible();
  await capture(mainWindow, "93-duplicates-delete");
  await mainWindow.getByRole("button", { name: "Cancel", exact: true }).click();
});

// The app asks only while the feature is off, so this test uses the photo folder without the speech setting.
test("speech download question", async ({ electronApp, mainWindow }) => {
  await openE2ePhotoLibrary(electronApp, mainWindow);
  await sidebarButton(mainWindow, path.normalize(E2E_PHOTOS_DIR)).click({ button: "right" });
  const menu = mainWindow.locator("[data-sidebar-tree-menu]");
  await menu.getByRole("menuitem", { name: "AI analysis", exact: true }).click();
  await menu.getByRole("menuitem", { name: "Video speech to text", exact: true }).click();
  await menu.getByRole("menuitem", { name: "Start", exact: true }).click();
  await expect(mainWindow.getByRole("dialog", { name: "Download models for video speech?" })).toBeVisible();
  await captureBothSizes(mainWindow, "92-speech-download");
});
