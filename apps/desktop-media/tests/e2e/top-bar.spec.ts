import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures/app-fixture";
import {
  clickSidebarLibraryRoot,
  hideSidebar,
  mainPanel,
  pageBar,
  pageTitle,
  sidebarButton,
} from "./fixtures/desktop-sidebar";
import {
  addLibrary,
  chooseInFolderMenu,
  expectDuplicatesResult,
  waitForStoredSettings,
} from "./fixtures/navigation-rules-helpers";
import { createTestImageFolder, E2E_JPEG_VARIANTS_BASE64, removeTestImageFolder } from "./fixtures/test-images";

/** The bar above every page: one title, the actions of the page, and the menus that open from it. */

/** 1024 x 720 at 150% zoom. */
const SMALLEST_WINDOW = { width: 683, height: 480 };
const FOLDER_ACTIONS = [
  "Open AI search",
  "Open filters",
  "Grid view",
  "List view",
  "Broadcast folder to TV",
  "More actions",
];

let folder: string;
let name: string;

test.beforeAll(() => {
  folder = createTestImageFolder(E2E_JPEG_VARIANTS_BASE64.length);
  name = path.basename(folder);
});

test.afterAll(() => {
  removeTestImageFolder(folder);
});

test.beforeEach(async ({ electronApp, mainWindow }) => {
  await waitForStoredSettings(mainWindow);
  await addLibrary(electronApp, mainWindow, folder);
});

const barButton = (page: Page, label: string): Locator => pageBar(page).getByRole("button", { name: label, exact: true });
const filtersButton = (page: Page): Locator => page.getByTestId("desktop-quick-filters-trigger");
const filtersMenu = (page: Page): Locator => page.getByTestId("desktop-quick-filters-menu");
const moreMenu = (page: Page): Locator => page.locator(".desktop-actions-menu");
const panelState = (page: Page): Locator => page.locator("[data-panel-visible]");

async function openFolder(page: Page): Promise<void> {
  await clickSidebarLibraryRoot(page, folder);
  await expect(mainPanel(page).getByRole("img", { name: "test-photo-1.jpg" })).toBeVisible();
}

/** The title is the only level 1 heading of the whole page, not only of the bar. */
async function expectOneTitle(page: Page, title: string, tooltip = title): Promise<void> {
  await expect(pageTitle(page, title)).toBeVisible();
  await expect(pageTitle(page, title)).toHaveAttribute("title", tooltip);
  await expect(page.locator("h1")).toHaveCount(1);
}

test("the folder view shows the name, the path in the tooltip, and every action", async ({ mainWindow }) => {
  await openFolder(mainWindow);
  await expectOneTitle(mainWindow, name, path.normalize(folder));
  for (const label of FOLDER_ACTIONS) await expect(barButton(mainWindow, label)).toBeVisible();

  const dashboard = mainPanel(mainWindow).getByRole("button", { name: "Open folder analysis summary" });
  const barBox = (await pageBar(mainWindow).boundingBox())!;
  expect((await dashboard.boundingBox())!.y).toBeGreaterThanOrEqual(barBox.y + barBox.height);
});

test("every page has one title", async ({ mainWindow }) => {
  const folderPath = path.normalize(folder);
  await expectOneTitle(mainWindow, "Folders");
  await sidebarButton(mainWindow, "Albums").click();
  await expectOneTitle(mainWindow, "Albums");
  await sidebarButton(mainWindow, "People").click();
  for (const tab of ["People", "People groups", "Tagged faces", "Untagged faces"]) {
    await mainPanel(mainWindow).getByRole("tab", { name: tab, exact: true }).click();
    await expectOneTitle(mainWindow, "People");
  }
  await sidebarButton(mainWindow, "Invoices & Receipts").click();
  await mainWindow.getByRole("button", { name: "Close guide" }).click();
  await expectOneTitle(mainWindow, "Invoices & Receipts");
  await sidebarButton(mainWindow, "Settings").click();
  await expectOneTitle(mainWindow, "Settings");

  // With one library, the entries of Insights open its view. Closing the view shows the list of libraries.
  await sidebarButton(mainWindow, "Folder analysis status").click();
  await expectOneTitle(mainWindow, `Folder analysis: ${name}`, folderPath);
  await barButton(mainWindow, "Back to images").click();
  await expectOneTitle(mainWindow, "Folder analysis status");
  await sidebarButton(mainWindow, "Wrongly rotated images").click();
  await expectOneTitle(mainWindow, `Wrongly rotated images: ${name}`, folderPath);
  await barButton(mainWindow, "Close wrongly rotated images").click();
  await expectOneTitle(mainWindow, "Wrongly rotated images");
  await sidebarButton(mainWindow, "Duplicate files").click();
  await expectDuplicatesResult(mainWindow);
  await expectOneTitle(mainWindow, `Duplicate files: ${name} (with subfolders)`, folderPath);
  await barButton(mainWindow, "Exit duplicates view").click();
  await expectOneTitle(mainWindow, "Duplicate files");

  await openFolder(mainWindow);
  await expectOneTitle(mainWindow, name, folderPath);
  await chooseInFolderMenu(mainWindow, folder, ["Dashboard"]);
  await expectOneTitle(mainWindow, `Folder analysis: ${name}`, folderPath);
});

test("Escape and a press outside close the filters and More", async ({ mainWindow }) => {
  await openFolder(mainWindow);
  const popovers = [
    { button: filtersButton(mainWindow), menu: filtersMenu(mainWindow) },
    { button: barButton(mainWindow, "More actions"), menu: moreMenu(mainWindow) },
  ];
  for (const { button, menu } of popovers) {
    await button.click();
    await expect(menu).toBeVisible();
    await mainWindow.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.click();
    await expect(menu).toBeVisible();
    await pageTitle(mainWindow, name).click();
    await expect(menu).toHaveCount(0);
  }
});

test("leaving the page by keyboard closes the filters, and Escape belongs to the next page", async ({ mainWindow }) => {
  await openFolder(mainWindow);
  await filtersButton(mainWindow).focus();
  await mainWindow.keyboard.press("Enter");
  await expect(filtersMenu(mainWindow)).toBeVisible();
  await sidebarButton(mainWindow, "People").focus();
  await mainWindow.keyboard.press("Enter");
  await expectOneTitle(mainWindow, "People");

  await barButton(mainWindow, "Add person").focus();
  await mainWindow.keyboard.press("Enter");
  const nameField = mainPanel(mainWindow).getByPlaceholder("Name", { exact: true });
  await expect(nameField).toBeFocused();
  await mainWindow.keyboard.press("Escape");
  await expect(nameField).toHaveCount(0);

  await openFolder(mainWindow);
  await expect(filtersMenu(mainWindow)).toHaveCount(0);
});

test("the X of the image edit suggestions goes back to the photos", async ({ mainWindow }) => {
  await openFolder(mainWindow);
  await barButton(mainWindow, "More actions").click();
  await moreMenu(mainWindow).getByRole("button", { name: "Image edit suggestions" }).click();
  await expectOneTitle(mainWindow, "Image edit suggestions", path.normalize(folder));
  await barButton(mainWindow, "Back to photos").click();
  await expectOneTitle(mainWindow, name, path.normalize(folder));
});

test("the first Escape closes the menu and keeps a floating panel", async ({ mainWindow }) => {
  await openFolder(mainWindow);
  await sidebarButton(mainWindow, "Sidebar display").click();
  await mainWindow.getByRole("menuitemcheckbox", { name: "Float over the page" }).click();
  await hideSidebar(mainWindow);
  await filtersButton(mainWindow).click();
  await expect(filtersMenu(mainWindow)).toBeVisible();

  // With the keyboard, because a press on the button of the panel closes the filters.
  await barButton(mainWindow, "Toggle sidebar").focus();
  await mainWindow.keyboard.press("Enter");
  await expect(panelState(mainWindow)).toHaveAttribute("data-panel-visible", "true");
  await expect(filtersMenu(mainWindow)).toBeVisible();

  await mainWindow.keyboard.press("Escape");
  await expect(filtersMenu(mainWindow)).toHaveCount(0);
  await expect(panelState(mainWindow)).toHaveAttribute("data-panel-visible", "true");
});

test("Escape closes an open list of the filters before the filters", async ({ mainWindow }) => {
  await openFolder(mainWindow);
  await filtersButton(mainWindow).click();
  await filtersMenu(mainWindow).locator("[aria-haspopup='listbox']").first().click();
  await expect(mainWindow.getByRole("listbox")).toBeVisible();

  await mainWindow.keyboard.press("Escape");
  await expect(mainWindow.getByRole("listbox")).toHaveCount(0);
  await expect(filtersMenu(mainWindow)).toBeVisible();
  await mainWindow.keyboard.press("Escape");
  await expect(filtersMenu(mainWindow)).toHaveCount(0);
});

test("in the smallest window, every action and the last entry of More are reachable", async ({ mainWindow }) => {
  await openFolder(mainWindow);
  await mainWindow.setViewportSize(SMALLEST_WINDOW);
  for (const label of ["Toggle sidebar", ...FOLDER_ACTIONS]) {
    await expect(barButton(mainWindow, label)).toBeInViewport({ ratio: 1 });
  }

  await barButton(mainWindow, "More actions").click();
  const menu = moreMenu(mainWindow);
  await expect(menu).toBeInViewport({ ratio: 1 });
  for (const label of ["Index images for AI search", "Face detection", "Analysis and data extraction", "Video speech to text"]) {
    await menu.getByRole("button", { name: label, exact: true }).click();
  }
  await expect(menu).toBeInViewport({ ratio: 1 });
  // A press scrolls to it first, and fails when something covers it.
  const last = menu.locator("button:enabled, input:enabled").last();
  await last.click();
  await expect(last).toBeInViewport({ ratio: 1 });
});

test("Tab goes from the panel button to the actions and then into the page", async ({ mainWindow }) => {
  await openFolder(mainWindow);
  await hideSidebar(mainWindow);
  await barButton(mainWindow, "Toggle sidebar").focus();
  // A hidden panel has two buttons in the bar.
  for (const label of ["Sidebar display", ...FOLDER_ACTIONS]) {
    await mainWindow.keyboard.press("Tab");
    await expect(barButton(mainWindow, label)).toBeFocused();
  }
  await mainWindow.keyboard.press("Tab");
  await expect(mainPanel(mainWindow).locator(":focus")).toHaveCount(1);
});

test("changing pages during a folder scan does not end in an update loop", async ({ mainWindow }) => {
  const errors: string[] = [];
  mainWindow.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  mainWindow.on("pageerror", (error) => errors.push(error.message));

  await openFolder(mainWindow);
  const scan = mainWindow.evaluate(async (folderPath) => {
    let progressEvents = 0;
    window.desktopApi.onMetadataScanProgress(() => {
      progressEvents += 1;
    });
    for (let run = 0; run < 5; run += 1) {
      await window.desktopApi.scanFolderMetadata({ folderPath, recursive: true });
    }
    return progressEvents;
  }, folder);
  for (const entry of ["People", "Albums", "Settings", "Folder analysis status", "Folders"]) {
    await sidebarButton(mainWindow, entry).click();
    await expect(mainWindow.locator("h1")).toHaveCount(1);
  }
  expect(await scan).toBeGreaterThan(0);
  // The built app has the short text of React: error 185 is "Maximum update depth exceeded".
  expect(errors.filter((text) => /Maximum update depth|React error #185/.test(text))).toEqual([]);
});
