import type { Page } from "@playwright/test";
import { test, expect } from "../e2e/fixtures/app-fixture";
import {
  hideSidebar,
  mainDesktopSidebar,
  mainPanel,
  setSidebarLayout,
  showSidebar,
  sidebarButton,
} from "../e2e/fixtures/desktop-sidebar";

const ENTRIES = [
  "Folders",
  "Albums",
  "People",
  "Invoices & Receipts",
  "Folder analysis status",
  "Wrongly rotated images",
  "Duplicate files",
  "Settings",
];

/** The entry of the open page, and only this one. */
async function expectActive(page: Page, name: string): Promise<void> {
  const active = mainDesktopSidebar(page).locator('a[aria-current="page"]');
  await expect(active).toHaveCount(1);
  await expect(active).toHaveAccessibleName(name);
}

/** The width that the panel takes from the page. */
async function pageLeft(page: Page): Promise<number | undefined> {
  return (await mainPanel(page).boundingBox())?.x;
}

test.describe("Sidebar navigation", () => {
  test("each entry opens its page", async ({ mainWindow }) => {
    const page = mainPanel(mainWindow);
    await expectActive(mainWindow, "Folders");
    await expect(page.locator(".empty-state")).toBeVisible();

    const open = async (name: string): Promise<void> => {
      await sidebarButton(mainWindow, name).click();
      await expectActive(mainWindow, name);
      await expect(page.locator(".empty-state")).toHaveCount(0);
    };
    await open("Albums");
    await expect(page.getByRole("heading", { name: "Albums", exact: true })).toBeVisible();
    await open("People");
    await expect(page.getByText("No person tags yet.")).toBeVisible();
    for (const name of ["Folder analysis status", "Wrongly rotated images", "Duplicate files"]) {
      await open(name);
      await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    }
    await open("Settings");
    await expect(page.locator("details summary").first()).toBeVisible();

    await sidebarButton(mainWindow, "Folders").click();
    await expectActive(mainWindow, "Folders");
    await expect(page.locator(".empty-state")).toBeVisible();
  });

  test("Invoices & Receipts opens with one click and shows the sample table without invoices", async ({
    mainWindow,
  }) => {
    await sidebarButton(mainWindow, "Invoices & Receipts").click();
    await expect(mainWindow.getByRole("status")).toContainText(/Example only/i);
    await expect(mainWindow.getByText("Café Solstice")).toBeVisible();
  });

  test("icons only is a narrow bar with all entries, Settings and the libraries", async ({ mainWindow }) => {
    await expect.poll(() => pageLeft(mainWindow)).toBe(320);
    await setSidebarLayout(mainWindow, "Icons only");
    await expect.poll(() => pageLeft(mainWindow)).toBe(72);
    for (const name of ENTRIES) {
      await expect(sidebarButton(mainWindow, name).locator("svg")).toBeInViewport({ ratio: 1 });
    }
    await expect(sidebarButton(mainWindow, "Libraries")).toBeInViewport({ ratio: 1 });
    await setSidebarLayout(mainWindow, "Expanded");
    await expect.poll(() => pageLeft(mainWindow)).toBe(320);
  });

  test("Toggle sidebar hides and shows the panel", async ({ mainWindow }) => {
    await expect.poll(() => pageLeft(mainWindow)).toBe(320);
    await hideSidebar(mainWindow);
    await expect.poll(() => pageLeft(mainWindow)).toBe(0);
    await expect(mainDesktopSidebar(mainWindow)).not.toBeInViewport();
    await showSidebar(mainWindow);
    await expect.poll(() => pageLeft(mainWindow)).toBe(320);
    await expect(sidebarButton(mainWindow, "People")).toBeInViewport();
  });
});
