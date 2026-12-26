import { expect, test } from "./fixtures/app-fixture";
import { mainPanel, pageBar, pageTitle, sidebarButton } from "./fixtures/desktop-sidebar";
import {
  emptyFoldersPage,
  expectFolded,
  expectUnfolded,
  waitForStoredSettings,
} from "./fixtures/navigation-rules-helpers";

/**
 * Pins how the entries of the navigation panel behave without a library. The R numbers are the rules in
 * docs/IMPLEMENTATION-LOG/refactoring/2026-12_shared-app-nav/P3-navigation-actions.md.
 */

test.beforeEach(async ({ mainWindow }) => {
  await waitForStoredSettings(mainWindow);
});

test.describe("Navigation rules without a library", () => {
  test("a second click on an entry keeps the page and the content", async ({ mainWindow }) => {
    await expectUnfolded(mainWindow, "Folders");
    await sidebarButton(mainWindow, "Folders").click();
    await expectUnfolded(mainWindow, "Folders");
    await expect(emptyFoldersPage(mainWindow)).toBeVisible();

    for (const click of ["first", "second"]) {
      await test.step(`${click} click on Albums`, async () => {
        await sidebarButton(mainWindow, "Albums").click();
        await expectUnfolded(mainWindow, "Albums");
        await expectUnfolded(mainWindow, "Folders");
        await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
      });
    }

    for (const name of ["People", "Folder analysis status", "Settings"]) {
      await sidebarButton(mainWindow, name).click();
      await expect(pageTitle(mainWindow, name)).toBeVisible();
      await sidebarButton(mainWindow, name).click();
      await expect(pageTitle(mainWindow, name)).toBeVisible();
    }
  });

  test("the arrow of Folders and of Albums folds only the content", async ({ mainWindow }) => {
    const addFolder = sidebarButton(mainWindow, "Add library folder");
    await expect(addFolder).toBeVisible();
    await sidebarButton(mainWindow, "Collapse Folders").click();
    await expectFolded(mainWindow, "Folders");
    await expect(addFolder).toBeHidden();
    await expect(emptyFoldersPage(mainWindow)).toBeVisible();

    const smartAlbums = sidebarButton(mainWindow, "SMART ALBUMS");
    await sidebarButton(mainWindow, "Expand Albums").click();
    await expect(smartAlbums).toBeVisible();
    await expect(emptyFoldersPage(mainWindow)).toBeVisible();

    await sidebarButton(mainWindow, "Albums").click();
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
    await sidebarButton(mainWindow, "Collapse Albums").click();
    await expectFolded(mainWindow, "Albums");
    await expect(smartAlbums).toBeHidden();
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();

    await sidebarButton(mainWindow, "Expand Folders").click();
    await expect(addFolder).toBeVisible();
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
  });

  test("Documents and Insights pages open with one click", async ({ mainWindow }) => {
    for (const name of ["Folder analysis status", "Wrongly rotated images", "Duplicate files"]) {
      await sidebarButton(mainWindow, name).click();
      await expect(pageTitle(mainWindow, name)).toBeVisible();
    }
    await sidebarButton(mainWindow, "Invoices & Receipts").click();
    await expect(pageTitle(mainWindow, "Invoices & Receipts")).toBeVisible();
    await expect(pageTitle(mainWindow, "Duplicate files")).toBeHidden();
  });

  test("Albums keeps an open smart album while another section is shown (R3)", async ({ mainWindow }) => {
    await sidebarButton(mainWindow, "Albums").click();
    await sidebarButton(mainWindow, "SMART ALBUMS").click();
    await sidebarButton(mainWindow, "Country > Area > City").click();
    await expect(pageTitle(mainWindow, "Country > Area > City")).toBeVisible();

    await sidebarButton(mainWindow, "Folders").click();
    await expect(pageTitle(mainWindow, "Country > Area > City")).toBeHidden();

    await sidebarButton(mainWindow, "Albums").click();
    await expect(pageTitle(mainWindow, "Country > Area > City")).toBeVisible();
  });

  test("another click on Albums keeps the album search, coming from another section closes it (R3)", async ({
    mainWindow,
  }) => {
    const main = mainPanel(mainWindow);
    await sidebarButton(mainWindow, "Albums").click();
    // The search is only offered when there is an album.
    await main.getByPlaceholder("New album title").fill("Navigation rules");
    await main.getByRole("button", { name: "Create", exact: true }).click();
    await pageBar(mainWindow).getByRole("button", { name: "Back to albums" }).click();
    await pageBar(mainWindow).getByRole("button", { name: "Show album search" }).click();
    await expect(main.getByPlaceholder("Album title", { exact: true })).toBeVisible();

    await sidebarButton(mainWindow, "Albums").click();
    await expectUnfolded(mainWindow, "Albums");
    await expect(main.getByPlaceholder("Album title", { exact: true })).toBeVisible();

    await sidebarButton(mainWindow, "Folders").click();
    await expect(emptyFoldersPage(mainWindow)).toBeVisible();
    await sidebarButton(mainWindow, "Albums").click();
    await expect(pageBar(mainWindow).getByRole("button", { name: "Show album search" })).toBeVisible();
    await expect(main.getByPlaceholder("Album title", { exact: true })).toBeHidden();
  });
});
