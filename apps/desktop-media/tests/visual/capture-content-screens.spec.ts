import path from "node:path";
import type { ElectronApplication, Page } from "@playwright/test";
import type { SmartAlbumPlacesResult, SmartAlbumYearsResult } from "@emk/shared-contracts";
import { IPC_CHANNELS } from "../../src/shared/ipc";
import { expect, test } from "../e2e/fixtures/app-fixture";
import { SMALL_VIEWPORT } from "../e2e/fixtures/visual-capture";
import { capture, mainPanel, prepareWindow, sidebarButton, waitForNoSpinner } from "./capture-helpers";
import { mockFaces } from "./mock-faces";
import { mockDocuments, mockSmartAlbumItems } from "./mock-library-content";
import { mockPeople, openRootDashboard, openVisualLibrary } from "./visual-library-steps";

/** One picture in the normal window and one in the smallest window the design supports. */
async function captureBothSizes(page: Page, name: string): Promise<void> {
  await capture(page, name);
  await capture(page, `${name}-small`, { size: SMALL_VIEWPORT });
}

async function replaceHandler(electronApp: ElectronApplication, channel: string, result: unknown): Promise<void> {
  await electronApp.evaluate(
    ({ ipcMain }, entry) => {
      ipcMain.removeHandler(entry.channel);
      ipcMain.handle(entry.channel, () => entry.result);
    },
    { channel, result },
  );
}

test.beforeEach(async ({ mainWindow }) => {
  test.setTimeout(600_000);
  await prepareWindow(mainWindow);
});

test("people with faces", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await mockPeople(electronApp);
  await mockFaces(electronApp, library);
  const panel = mainPanel(mainWindow);
  await sidebarButton(mainWindow, "People").click();
  await expect(panel.getByText("Grandpa Joe")).toBeVisible();
  await captureBothSizes(mainWindow, "68-people-rows");

  await panel.getByRole("tab", { name: "Tagged faces", exact: true }).click();
  await expect(panel.getByRole("img", { name: "Photo preview" }).first()).toBeVisible();
  await waitForNoSpinner(panel);
  await captureBothSizes(mainWindow, "69-tagged-faces");

  await panel.getByRole("tab", { name: "Untagged faces", exact: true }).click();
  await panel.getByText("6 faces").click();
  await expect(panel.getByRole("img", { name: "Face", exact: true }).nth(6)).toBeVisible();
  await waitForNoSpinner(panel);
  await captureBothSizes(mainWindow, "70-untagged-groups");
});

test("smart albums with content", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  const covers = [
    path.join(library.done, "20200821_101037.jpg"),
    path.join(library.longName, "20210724_074059.jpg"),
    path.join(library.inProgress, "20210721_172049.jpg"),
  ];
  const years: SmartAlbumYearsResult = {
    years: covers.map((coverSourcePath, index) => ({
      year: String(2024 - index),
      mediaCount: 1240 - index * 300,
      manualRatedCount: 42,
      aiRatedCount: 860,
      coverSourcePath,
      coverMediaKind: "image",
    })),
  };
  const entry = (group: string, city: string, mediaCount: number) => ({
    id: `${group}-${city}`, country: "Switzerland", city, group, area1: group, area2: group, label: city, mediaCount,
  });
  const places: SmartAlbumPlacesResult = {
    countries: [
      {
        country: "Switzerland",
        mediaCount: 420,
        groups: [
          { group: "Bern", mediaCount: 300, entries: [entry("Bern", "Interlaken", 180), entry("Bern", "Thun", 120)] },
          { group: "Valais", mediaCount: 120, entries: [entry("Valais", "Zermatt", 120)] },
        ],
      },
      { country: "Montenegro", mediaCount: 96, groups: [] },
    ],
  };
  await replaceHandler(electronApp, IPC_CHANNELS.listSmartAlbumYears, years);
  await replaceHandler(electronApp, IPC_CHANNELS.listSmartAlbumPlaces, places);
  await mockSmartAlbumItems(electronApp, library);
  const panel = mainPanel(mainWindow);
  await sidebarButton(mainWindow, "Albums").click();
  await sidebarButton(mainWindow, "SMART ALBUMS").click();
  await sidebarButton(mainWindow, "Best of Year").click();
  await expect(panel.getByText("2024", { exact: true })).toBeVisible();
  await captureBothSizes(mainWindow, "71-best-of-year-covers");

  for (const [name, item] of [
    ["72-country-year", "Country > Year > Area"],
    ["73-country-city", "Country > Area > City"],
  ] as const) {
    await sidebarButton(mainWindow, item).click();
    const country = panel.getByRole("button", { name: /Switzerland/ }).first();
    await country.click();
    if (item === "Country > Area > City") await panel.getByRole("button", { name: /Bern/ }).first().click();
    await captureBothSizes(mainWindow, name);
  }
});

test("documents, duplicates and rotation in detail", async ({ electronApp, mainWindow }) => {
  const library = await openVisualLibrary(electronApp, mainWindow);
  await mockDocuments(electronApp, library);
  const panel = mainPanel(mainWindow);
  await sidebarButton(mainWindow, "Documents").click();
  await sidebarButton(mainWindow, "Invoices & Receipts").click();
  await mainWindow.getByRole("button", { name: "Close guide" }).click();
  await expect(panel.locator("tbody tr")).toHaveCount(12);
  await panel.getByLabel("Issued by").fill("Market");
  await panel.getByRole("button", { name: "Hide thumbnails" }).click();
  await captureBothSizes(mainWindow, "74-documents-filtered");

  await sidebarButton(mainWindow, "Insights").click();
  await sidebarButton(mainWindow, "Duplicate files").click();
  await expect(panel.locator("tbody").getByText("2023 Winter").first()).toBeVisible({ timeout: 60_000 });
  await waitForNoSpinner(panel);
  await capture(mainWindow, "75-duplicate-folders-small", { size: SMALL_VIEWPORT });
  await panel.getByRole("button", { name: "By file", exact: true }).click();
  await panel.getByRole("checkbox").first().click();
  await captureBothSizes(mainWindow, "76-duplicates-by-file");

  await sidebarButton(mainWindow, "Folders").click();
  await openRootDashboard(mainWindow, library);
  await mainWindow.getByRole("button", { name: "View wrongly rotated images" }).click();
  await expect(panel.getByRole("button", { name: "Save", exact: true })).toHaveCount(6, { timeout: 60_000 });
  await capture(mainWindow, "77-rotation-review-small", { size: SMALL_VIEWPORT });
});
