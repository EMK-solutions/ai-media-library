import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, expect } from "../e2e/fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainDesktopSidebar } from "./fixtures/desktop-sidebar";
import { mockFolderDialog } from "./fixtures/mock-dialog";
import { createTestImageFolder, removeTestImageFolder } from "./fixtures/test-images";

const REAL_IMAGE_FOLDER = path.resolve(__dirname, "../../test-assets/e2e-photos");

let tempFolder: string;

test.beforeAll(() => {
  tempFolder = createTestImageFolder(5);
});

test.afterAll(() => {
  removeTestImageFolder(tempFolder);
});

test.describe("Folder browsing", () => {
  test("adding a library folder shows it in the sidebar tree", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, tempFolder);

    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    const sidebar = mainDesktopSidebar(mainWindow);
    await expect(
      sidebar.getByRole("button", { name: path.normalize(tempFolder), exact: true }),
    ).toBeVisible({ timeout: 5_000 });
  });

  test("clicking a folder in the tree selects it and updates the header", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, tempFolder);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    await clickSidebarLibraryRoot(mainWindow, tempFolder);

    const header = mainWindow.locator("header.panel-header");
    await expect(header).toContainText(tempFolder, { timeout: 10_000 });
  });

  test("selecting a folder clears the empty state", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, tempFolder);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    await clickSidebarLibraryRoot(mainWindow, tempFolder);

    // The header should update — the initial "Select a folder" placeholder is replaced
    const header = mainWindow.locator("header.panel-header");
    await expect(header).toContainText(tempFolder, { timeout: 10_000 });
  });

  test("real photos folder loads thumbnails into the grid", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, REAL_IMAGE_FOLDER);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    await clickSidebarLibraryRoot(mainWindow, REAL_IMAGE_FOLDER);

    const thumbnails = mainWindow.locator("main.main-panel img[alt]");
    await expect(thumbnails.first()).toBeVisible({ timeout: 15_000 });

    const count = await thumbnails.count();
    expect(count).toBeGreaterThanOrEqual(5);
  });

  test("clicking a thumbnail opens the photo viewer", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, REAL_IMAGE_FOLDER);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    await clickSidebarLibraryRoot(mainWindow, REAL_IMAGE_FOLDER);

    const thumbnail = mainWindow.locator("main.main-panel img[alt]").first();
    await expect(thumbnail).toBeVisible({ timeout: 15_000 });
    // force: true because the card's overlay div sits on top of the img
    await thumbnail.click({ force: true });

    const viewer = mainWindow.locator(".media-swiper-theme");
    await expect(viewer).toBeVisible({ timeout: 15_000 });
  });

  test("removing a library from row menu hides it without deleting files", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, tempFolder);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    const sidebar = mainDesktopSidebar(mainWindow);
    const normalizedTemp = path.normalize(tempFolder);

    await clickSidebarLibraryRoot(mainWindow, tempFolder);
    await expect(mainWindow.locator("header.panel-header")).toContainText(tempFolder, { timeout: 10_000 });

    // The app asks only when it has records of the folder.
    const countRecords = () =>
      mainWindow.evaluate(async (folderPath) => {
        const result = await window.desktopApi.folderRecords.count({ folderPath, keptFolders: [] });
        return result.ok ? result.itemCount : -1;
      }, tempFolder);
    await expect.poll(countRecords, { timeout: 20_000 }).toBe(5);

    await sidebar
      .getByRole("button", { name: normalizedTemp, exact: true })
      .click({ button: "right" });
    await mainWindow
      .locator("[data-sidebar-tree-menu]")
      .getByRole("menuitem", { name: "Remove from library" })
      .click();
    const dialog = mainWindow.getByRole("dialog", { name: /^Remove “/ });
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();

    await expect(sidebar.getByRole("button", { name: normalizedTemp, exact: true })).toBeHidden({
      timeout: 5_000,
    });
    await expect(mainWindow.locator(".empty-state")).toContainText("Select a folder to view media");
    expect(fs.readdirSync(tempFolder)).toHaveLength(5);
  });

  test("selecting an expanded folder replaces a child renamed on disk", async ({ electronApp, mainWindow }) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-rename-"));
    const oldChild = path.join(root, "emk-old-child");
    const newChild = path.join(root, "emk-new-child");
    fs.mkdirSync(oldChild);
    try {
      await mockFolderDialog(electronApp, root);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();

      const sidebar = mainDesktopSidebar(mainWindow);
      await clickSidebarLibraryRoot(mainWindow, root);
      const oldRow = sidebar.getByRole("button", { name: "emk-old-child", exact: true });
      await expect(oldRow).toBeVisible({ timeout: 10_000 });

      fs.renameSync(oldChild, newChild);
      await clickSidebarLibraryRoot(mainWindow, root);

      await expect(oldRow).toBeHidden({ timeout: 10_000 });
      await expect(sidebar.getByRole("button", { name: "emk-new-child", exact: true })).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
