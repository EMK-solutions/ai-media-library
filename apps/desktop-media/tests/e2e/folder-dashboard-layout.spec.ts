import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { expect, restartApp, test } from "./fixtures/app-fixture";
import { chooseDashboardLayout } from "./fixtures/dashboard-layout";
import { clickSidebarLibraryRoot, mainDesktopSidebar } from "./fixtures/desktop-sidebar";
import { mockFolderDialog } from "./fixtures/mock-dialog";
import { dashboardTitle } from "./fixtures/navigation-rules-helpers";
import { createMoveChurnFixture, removeMoveChurnFixture, type MoveChurnFixture } from "./fixtures/test-images";

/** Settings -> "Dashboard layout": the compact cards, or the classic cards and tables. */

let fixture: MoveChurnFixture;

test.beforeAll(() => {
  fixture = createMoveChurnFixture();
});

test.afterAll(() => {
  removeMoveChurnFixture(fixture);
});

const dashboard = (page: Page, layout: "compact" | "classic"): Locator =>
  page.locator(`[data-dashboard-layout="${layout}"]`);

async function openDashboard(page: Page): Promise<void> {
  await mainDesktopSidebar(page).getByRole("button", { name: fixture.root, exact: true }).click({ button: "right" });
  await page
    .locator("[data-sidebar-tree-menu]")
    .getByRole("menuitem", { name: "Dashboard", exact: true })
    .click();
  await expect(dashboardTitle(page, path.basename(fixture.root))).toBeVisible();
}

async function expectOpenTab(page: Page, name: string): Promise<void> {
  await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute("aria-selected", "true");
}

test("the layout setting changes the dashboard, keeps its tab, and survives a restart", async ({
  electronApp,
  mainWindow,
}) => {
  await electronApp.evaluate(({ ipcMain }) => {
    const state = globalThis as unknown as { __e2eEnqueued: unknown[] };
    state.__e2eEnqueued = [];
    ipcMain.removeHandler("pipelines:enqueue-bundle");
    ipcMain.handle("pipelines:enqueue-bundle", (_event, request: unknown) => {
      state.__e2eEnqueued.push(request);
      return { ok: true, bundleId: "e2e-photo-bundle" };
    });
  });
  await mockFolderDialog(electronApp, fixture.root);
  await mainWindow.getByRole("button", { name: "Add library folder" }).click();
  await clickSidebarLibraryRoot(mainWindow, fixture.root);
  await mainWindow.evaluate(async (folderPath) => {
    await window.desktopApi.scanFolderMetadata({ folderPath, recursive: true });
  }, fixture.root);

  await openDashboard(mainWindow);
  await expect(dashboard(mainWindow, "compact")).toBeVisible();
  await mainWindow.getByRole("tab", { name: "Subfolders", exact: true }).click();
  await expect(dashboard(mainWindow, "compact").locator("table")).toBeVisible();

  await chooseDashboardLayout(mainWindow, "Classic");
  await openDashboard(mainWindow);
  const classic = dashboard(mainWindow, "classic");
  await expect(classic).toBeVisible();
  await expectOpenTab(mainWindow, "Subfolders");
  await expect(classic.locator("tbody").getByText("sub-a")).toBeVisible();

  await mainWindow.getByRole("tab", { name: "Summary", exact: true }).click();
  await expect(classic.getByRole("heading", { name: "Folder tree scan" })).toBeVisible();
  const runPhoto = classic.getByRole("button", { name: "Run Analysis and data extraction", exact: true });
  await expect(runPhoto).toBeEnabled({ timeout: 15_000 });
  await runPhoto.click();
  await expect
    .poll(() =>
      electronApp.evaluate(() => (globalThis as unknown as { __e2eEnqueued: unknown[] }).__e2eEnqueued.length),
    )
    .toBe(1);

  await expect
    .poll(() => mainWindow.evaluate(async () => (await window.desktopApi.getSettings()).folderScanning))
    .toMatchObject({ folderDashboardLayout: "classic" });
  const restarted = await restartApp(electronApp);
  try {
    const page = await restarted.firstWindow({ timeout: 180_000 });
    await clickSidebarLibraryRoot(page, fixture.root);
    await openDashboard(page);
    await expect(dashboard(page, "classic")).toBeVisible();
    await expectOpenTab(page, "Summary");

    await chooseDashboardLayout(page, "Compact cards");
    await openDashboard(page);
    await expect(dashboard(page, "compact")).toBeVisible();
  } finally {
    await restarted.close();
  }
});
