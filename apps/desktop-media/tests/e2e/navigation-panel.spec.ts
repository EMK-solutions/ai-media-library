import fs from "node:fs";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import type { NavigationPanelSettings } from "../../src/shared/navigation-panel-settings";
import { hideSidebar, mainDesktopSidebar, mainPanel, setSidebarLayout, showSidebar, sidebarButton } from "./fixtures/desktop-sidebar";
import {
  createPhotoFolder,
  expect,
  removePhotoFolders,
  test,
  type LibraryTestApp,
} from "./fixtures/library-profiles-fixture";
import { folderRoot } from "./fixtures/library-ui-helpers";
import { addLibrary, chooseInFolderMenu, waitForStoredSettings } from "./fixtures/navigation-rules-helpers";

const panelState = (page: Page): Locator => page.locator("[data-panel-visible]");
const layoutState = (page: Page): Locator => page.locator("[data-layout]");

type PanelOption = "Close on item click" | "Float over the page";

const optionItem = (page: Page, name: PanelOption): Locator =>
  page.getByRole("menuitemcheckbox", { name, exact: true });

async function turnOn(page: Page, name: PanelOption): Promise<void> {
  await sidebarButton(page, "Sidebar display").click();
  await optionItem(page, name).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

async function expectTurnedOn(page: Page, name: PanelOption): Promise<void> {
  await sidebarButton(page, "Sidebar display").click();
  await expect(optionItem(page, name)).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** The width that the panel takes from the page. */
async function expectPageLeft(page: Page, expected: number): Promise<void> {
  await expect.poll(async () => (await mainPanel(page).boundingBox())?.x).toBe(expected);
}

/** Waits until the settings file has the values, then starts the app again with the same data. */
async function startAgain(
  libraryApp: LibraryTestApp,
  page: Page,
  expected: Partial<NavigationPanelSettings>,
): Promise<Page> {
  await expect
    .poll(() => page.evaluate(async () => (await window.desktopApi.getSettings()).navigationPanel))
    .toMatchObject(expected);
  await libraryApp.quit();
  return libraryApp.start();
}

async function startWithFolder(libraryApp: LibraryTestApp): Promise<{ page: Page; folder: string }> {
  const folder = createPhotoFolder();
  const page = await libraryApp.start();
  await waitForStoredSettings(page);
  await addLibrary(libraryApp.app(), page, folder);
  return { page, folder };
}

test.describe("Navigation panel", () => {
  test.afterEach(async ({ libraryApp }) => {
    await libraryApp.quit();
    removePhotoFolders();
  });

  test("icons only and Close on item click are kept after a new start", async ({ libraryApp }) => {
    let page = await libraryApp.start();
    await turnOn(page, "Close on item click");
    await setSidebarLayout(page, "Icons only");
    page = await startAgain(libraryApp, page, { layout: "icon", hideOnItemSelect: true });
    await expect(layoutState(page)).toHaveAttribute("data-layout", "icon");
    await expectPageLeft(page, 72);
    await expectTurnedOn(page, "Close on item click");
  });

  test("a hidden panel is kept after a new start", async ({ libraryApp }) => {
    let page = await libraryApp.start();
    await hideSidebar(page);
    page = await startAgain(libraryApp, page, { visible: false });
    await expect(panelState(page)).toHaveAttribute("data-panel-visible", "false");
    await expectPageLeft(page, 0);
    await showSidebar(page);
    await expectPageLeft(page, 320);
  });

  test("a floating panel is kept after a new start", async ({ libraryApp }) => {
    let page = await libraryApp.start();
    await turnOn(page, "Float over the page");
    page = await startAgain(libraryApp, page, { floatOverPage: true });
    await expect(panelState(page)).toHaveAttribute("data-panel-visible", "true");
    await expectPageLeft(page, 0);
    await expectTurnedOn(page, "Float over the page");
  });

  test("a collapsed sidebar of an older version starts in icons only", async ({ libraryApp }) => {
    fs.writeFileSync(
      path.join(libraryApp.userDataPath, "media-settings.json"),
      JSON.stringify({ sidebarCollapsed: true }),
    );
    const page = await libraryApp.start();
    await expect(layoutState(page)).toHaveAttribute("data-layout", "icon");
    await expectPageLeft(page, 72);
  });

  test("Folders in icons only widens the panel, and choosing a folder narrows it again", async ({ libraryApp }) => {
    const { page, folder } = await startWithFolder(libraryApp);
    await setSidebarLayout(page, "Icons only");
    await expectPageLeft(page, 72);
    await expect(folderRoot(page, folder)).not.toBeVisible();

    await sidebarButton(page, "Folders").click();
    await expect(folderRoot(page, folder)).toBeInViewport({ ratio: 1 });
    await expectPageLeft(page, 320);

    await folderRoot(page, folder).click();
    await expect(mainPanel(page).getByRole("img", { name: "test-photo-1.jpg" })).toBeVisible();
    await expectPageLeft(page, 72);
    await expect(folderRoot(page, folder)).not.toBeVisible();
  });

  test("a floating panel stays while the folder menu is open and hides after choosing a folder", async ({
    libraryApp,
  }) => {
    const { page, folder } = await startWithFolder(libraryApp);
    await turnOn(page, "Float over the page");
    await expectPageLeft(page, 0);
    await expect(panelState(page)).toHaveAttribute("data-panel-visible", "true");

    await folderRoot(page, folder).click({ button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Find duplicates", exact: true }).click();
    await expect(menu.getByRole("menuitem", { name: "Start", exact: true })).toBeVisible();
    await expect(panelState(page)).toHaveAttribute("data-panel-visible", "true");
    await folderRoot(page, folder).click();

    await expect(panelState(page)).toHaveAttribute("data-panel-visible", "false");
    await expect(mainPanel(page).getByRole("img", { name: "test-photo-1.jpg" })).toBeVisible();

    await showSidebar(page);
    await chooseInFolderMenu(page, folder, ["Dashboard"]);
    await expect(panelState(page)).toHaveAttribute("data-panel-visible", "false");
  });

  test("the folder menu of the lowest visible row lies inside a small window", async ({ libraryApp }) => {
    const folder = createPhotoFolder();
    for (let year = 1991; year <= 2030; year += 1) fs.mkdirSync(path.join(folder, `Year ${year}`));
    const page = await libraryApp.start();
    await waitForStoredSettings(page);
    let viewport = { width: 1024, height: 720 };
    await page.setViewportSize(viewport);
    await addLibrary(libraryApp.app(), page, folder);
    await folderRoot(page, folder).click();
    await expect(sidebarButton(page, "Year 1991")).toBeVisible();

    const footerTop = (await sidebarButton(page, "Settings").boundingBox())!.y;
    const lowest = await mainDesktopSidebar(page)
      .getByRole("button", { name: /^Year / })
      .evaluateAll(
        (rows, limit) =>
          rows.filter((row) => row.getBoundingClientRect().bottom < limit).at(-1)?.getAttribute("title") ?? "",
        // The scroll bar of the panel lies between the last row and the footer.
        footerTop - 20,
      );
    const row = sidebarButton(page, lowest);
    const rowBox = (await row.boundingBox())!;
    expect(viewport.height - rowBox.y).toBeLessThan(130);

    const menu = page.getByRole("menu", { name: "Folder menu" });
    const expectInsideWindow = async (): Promise<void> => {
      await expect(menu).toBeVisible();
      await expect
        .poll(async () => {
          const box = (await menu.boundingBox())!;
          return (
            box.x >= 0 &&
            box.y >= 0 &&
            box.x + box.width <= viewport.width &&
            box.y + box.height <= viewport.height
          );
        })
        .toBe(true);
    };

    await row.click({ button: "right" });
    await expectInsideWindow();
    for (const name of ["Scan for changes", "AI analysis", "Find duplicates"]) {
      await menu.getByRole("menuitem", { name, exact: true }).click();
      await expect(menu.getByRole("menuitem", { name: "Dashboard", exact: true })).toHaveCount(0);
      await expectInsideWindow();
      await menu.getByRole("menuitem").first().click();
      await expect(menu.getByRole("menuitem", { name: "Dashboard", exact: true })).toBeVisible();
    }
    await mainPanel(page).click({ position: { x: 300, y: 5 } });
    await expect(menu).toHaveCount(0);

    await row.hover();
    const more = mainDesktopSidebar(page).getByRole("button", { name: "More", exact: true });
    const moreBoxes = await more.evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().y));
    const rowCenter = rowBox.y + rowBox.height / 2;
    const index = moreBoxes.findIndex((y) => y <= rowCenter && rowCenter <= y + 40);
    await more.nth(index).click();
    await expectInsideWindow();

    // Lower than the menu, so the menu scrolls.
    viewport = { width: 1024, height: 120 };
    await page.setViewportSize(viewport);
    await expectInsideWindow();
    expect(await menu.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
    await menu.getByRole("menuitem", { name: "Find duplicates", exact: true }).click();
    await expect(menu.getByRole("menuitem", { name: "Start", exact: true })).toBeVisible();
    await expectInsideWindow();
  });

  test("Ctrl+B hides and shows an expanded panel, and that is kept", async ({ libraryApp }) => {
    let page = await libraryApp.start();
    await expectPageLeft(page, 320);
    await page.keyboard.press("Control+b");
    await expect(panelState(page)).toHaveAttribute("data-panel-visible", "false");
    await expectPageLeft(page, 0);

    page = await startAgain(libraryApp, page, { visible: false });
    await expectPageLeft(page, 0);
    await page.keyboard.press("Control+b");
    await expect(panelState(page)).toHaveAttribute("data-panel-visible", "true");
    await expectPageLeft(page, 320);

    page = await startAgain(libraryApp, page, { visible: true });
    await expectPageLeft(page, 320);
  });
});
