import { expect, test } from "./fixtures/app-fixture";
import {
  emptyFoldersPage,
  expectFolded,
  expectUnfolded,
  mainPanel,
  pageTitle,
  sidebarButton,
  toggleSidebarButton,
  waitForStoredSettings,
} from "./fixtures/navigation-rules-helpers";

/**
 * Pins how the sections of the sidebar behave without a library, oddities included. The R numbers are the rules in
 * docs/IMPLEMENTATION-LOG/refactoring/2026-12_shared-app-nav/P3-navigation-actions.md.
 */

test.beforeEach(async ({ mainWindow }) => {
  await waitForStoredSettings(mainWindow);
});

test.describe("Navigation rules without a library", () => {
  test("a second click folds a section and keeps the page; Documents and Insights only fold (R4, R6)", async ({
    mainWindow,
  }) => {
    await expectUnfolded(mainWindow, "Folders");

    for (const section of ["Insights", "Documents"]) {
      await sidebarButton(mainWindow, section).click();
      await expectUnfolded(mainWindow, section);
      await expectFolded(mainWindow, "Folders");
      await expect(emptyFoldersPage(mainWindow)).toBeVisible();
      await sidebarButton(mainWindow, section).click();
      await expectFolded(mainWindow, section);
      await expect(emptyFoldersPage(mainWindow)).toBeVisible();
    }

    await sidebarButton(mainWindow, "Albums").click();
    await expectUnfolded(mainWindow, "Albums");
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
    await sidebarButton(mainWindow, "Albums").click();
    await expectFolded(mainWindow, "Albums");
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
  });

  test("collapsed sidebar: People and Settings leave it collapsed and unfold nothing (R5)", async ({
    mainWindow,
  }) => {
    for (const section of ["People", "Settings"]) {
      await toggleSidebarButton(mainWindow, "Collapse").click();
      await sidebarButton(mainWindow, section).click();
      await expect(pageTitle(mainWindow, section)).toBeVisible();
      await expect(toggleSidebarButton(mainWindow, "Expand")).toBeVisible();

      // What is unfolded only shows once the sidebar is expanded.
      await toggleSidebarButton(mainWindow, "Expand").click();
      await expect(toggleSidebarButton(mainWindow, "Collapse")).toBeVisible();
      for (const name of ["Folders", "Albums", "People", "Documents", "Insights", "Settings"]) {
        await expectFolded(mainWindow, name);
      }
    }
  });

  test("collapsed sidebar: Folders and Albums expand it and always unfold (R5)", async ({ mainWindow }) => {
    // Folders is already unfolded here, so a plain toggle would fold it.
    await expectUnfolded(mainWindow, "Folders");
    await toggleSidebarButton(mainWindow, "Collapse").click();
    await sidebarButton(mainWindow, "Folders").click();
    await expect(toggleSidebarButton(mainWindow, "Collapse")).toBeVisible();
    await expectUnfolded(mainWindow, "Folders");
    await expect(emptyFoldersPage(mainWindow)).toBeVisible();

    await toggleSidebarButton(mainWindow, "Collapse").click();
    await sidebarButton(mainWindow, "Albums").click();
    await expect(toggleSidebarButton(mainWindow, "Collapse")).toBeVisible();
    await expectUnfolded(mainWindow, "Albums");
    await expect(pageTitle(mainWindow, "Albums")).toBeVisible();
  });

  test("collapsed sidebar: Documents and Insights expand it, unfold and open no page (R6)", async ({
    mainWindow,
  }) => {
    for (const section of ["Documents", "Insights"]) {
      await toggleSidebarButton(mainWindow, "Collapse").click();
      await sidebarButton(mainWindow, section).click();
      await expect(toggleSidebarButton(mainWindow, "Collapse")).toBeVisible();
      await expectUnfolded(mainWindow, section);
      await expect(emptyFoldersPage(mainWindow)).toBeVisible();
    }
  });

  // An oddity of the old sidebar, not a wish: expanding it unfolds the section of the open page,
  // which wins over the section that was clicked.
  test("collapsed sidebar with Invoices & Receipts open: Insights unfolds Documents (R8)", async ({
    mainWindow,
  }) => {
    await sidebarButton(mainWindow, "Documents").click();
    await sidebarButton(mainWindow, "Invoices & Receipts").click();
    const closeGuide = mainWindow.getByRole("button", { name: "Close guide" });
    await closeGuide.click();
    await expect(closeGuide).toBeHidden();

    await toggleSidebarButton(mainWindow, "Collapse").click();
    await sidebarButton(mainWindow, "Insights").click();
    await expect(toggleSidebarButton(mainWindow, "Collapse")).toBeVisible();
    await expectUnfolded(mainWindow, "Documents");
    await expectFolded(mainWindow, "Insights");
    await expect(mainPanel(mainWindow).getByRole("heading", { name: "Invoices & Receipts" })).toBeVisible();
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
    await main.getByRole("button", { name: "Back to albums" }).click();
    await main.getByRole("button", { name: "Show album search" }).click();
    await expect(main.getByPlaceholder("Album title", { exact: true })).toBeVisible();

    await sidebarButton(mainWindow, "Albums").click();
    await expectFolded(mainWindow, "Albums");
    await expect(main.getByPlaceholder("Album title", { exact: true })).toBeVisible();

    await sidebarButton(mainWindow, "Folders").click();
    await expect(emptyFoldersPage(mainWindow)).toBeVisible();
    await sidebarButton(mainWindow, "Albums").click();
    await expect(main.getByRole("button", { name: "Show album search" })).toBeVisible();
    await expect(main.getByPlaceholder("Album title", { exact: true })).toBeHidden();
  });
});
