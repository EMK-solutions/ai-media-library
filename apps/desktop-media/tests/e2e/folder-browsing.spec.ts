import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { test, expect } from "../e2e/fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainDesktopSidebar, mainPanel, pageTitle } from "./fixtures/desktop-sidebar";
import { addFolderButton, folderRoot, tabTo, watchFolderScan } from "./fixtures/library-ui-helpers";
import { mockFolderDialog } from "./fixtures/mock-dialog";
import { FOLDER_RECORDS_IPC_CHANNELS } from "../../src/shared/folder-records-ipc";
import { createTestImageFolder, E2E_JPEG_VARIANTS_BASE64, removeTestImageFolder } from "./fixtures/test-images";

const REAL_IMAGE_FOLDER = path.resolve(__dirname, "../../test-assets/e2e-photos");

let tempFolder: string;

test.beforeAll(() => {
  tempFolder = createTestImageFolder(5);
});

test.afterAll(() => {
  removeTestImageFolder(tempFolder);
});

/** The bar shows the name of the folder, and the full path in the tooltip. */
async function expectFolderTitle(page: Page, folder: string): Promise<void> {
  await expect(pageTitle(page, path.basename(folder))).toHaveAttribute("title", path.normalize(folder));
}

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

    await expectFolderTitle(mainWindow, tempFolder);
  });

  test("selecting a folder clears the empty state", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, tempFolder);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    await clickSidebarLibraryRoot(mainWindow, tempFolder);

    // The title of the page without a folder is replaced.
    await expectFolderTitle(mainWindow, tempFolder);
  });

  test("real photos folder loads thumbnails into the grid", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, REAL_IMAGE_FOLDER);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    await clickSidebarLibraryRoot(mainWindow, REAL_IMAGE_FOLDER);

    const thumbnails = mainPanel(mainWindow).locator("img[alt]");
    await expect(thumbnails.first()).toBeVisible({ timeout: 15_000 });

    const count = await thumbnails.count();
    expect(count).toBeGreaterThanOrEqual(5);
  });

  test("clicking a thumbnail opens the photo viewer", async ({ electronApp, mainWindow }) => {
    await mockFolderDialog(electronApp, REAL_IMAGE_FOLDER);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();

    await clickSidebarLibraryRoot(mainWindow, REAL_IMAGE_FOLDER);

    const thumbnail = mainPanel(mainWindow).locator("img[alt]").first();
    await expect(thumbnail).toBeVisible({ timeout: 15_000 });
    // force: true because the card's overlay div sits on top of the img
    await thumbnail.click({ force: true });

    const viewer = mainWindow.locator(".media-swiper-theme");
    await expect(viewer).toBeVisible({ timeout: 15_000 });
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

/** Adds a folder and waits until its scan has ended, so that no running work changes the questions below. */
async function addScannedFolder(app: ElectronApplication, page: Page, folder: string): Promise<void> {
  await mockFolderDialog(app, folder);
  const scanEnded = await watchFolderScan(page);
  await addFolderButton(page).click();
  await expect(folderRoot(page, folder)).toBeVisible();
  await scanEnded();
}

/** The files of the folder that the app has records of. -1 when it cannot tell. */
function countRecords(page: Page, folder: string): Promise<number> {
  return page.evaluate(async (folderPath) => {
    const result = await window.desktopApi.folderRecords.count({ folderPath, keptFolders: [] });
    return result.ok ? result.itemCount : -1;
  }, folder);
}

async function expectRecords(page: Page, folder: string, count: number): Promise<void> {
  await expect.poll(() => countRecords(page, folder)).toBe(count);
}

/**
 * Writes a different photo to each path. The scan knows a file by `stats.ino`, which Node rounds on Windows,
 * so two new files can look like one that moved. Such a file is put aside in `parent` and written again.
 */
function writePhotos(parent: string, files: string[]): void {
  const usedIds = new Set<number>();
  let asideCount = 0;
  for (const [index, file] of files.entries()) {
    const content = Buffer.from(E2E_JPEG_VARIANTS_BASE64[index]!, "base64");
    fs.writeFileSync(file, content);
    while (usedIds.has(fs.statSync(file).ino)) {
      // Not deleted, because the next file would get its place on the disk.
      fs.renameSync(file, path.join(parent, `aside-${asideCount}.jpg`));
      asideCount += 1;
      fs.writeFileSync(file, content);
    }
    usedIds.add(fs.statSync(file).ino);
  }
}

/** Name and content of each file in the folder. */
function readFiles(folder: string): Record<string, string> {
  const names = fs.readdirSync(folder).sort();
  return Object.fromEntries(names.map((name) => [name, fs.readFileSync(path.join(folder, name), "base64")]));
}

/** Chooses "Remove from library" in the menu of the folder. */
async function openRemoveQuestion(page: Page, folder: string): Promise<Locator> {
  await folderRoot(page, folder).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove from library" }).click();
  const dialog = page.getByRole("dialog", { name: `Remove “${folder}”?` });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("Removing a folder", () => {
  let parent: string;
  let photos: string;
  let photos2: string;

  test.beforeEach(() => {
    parent = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-remove-"));
    // The name of one is the start of the other.
    photos = path.join(parent, "photos");
    photos2 = path.join(parent, "photos-2");
    fs.mkdirSync(photos);
    fs.mkdirSync(photos2);
    const names = ["a.jpg", "b.jpg", "c.jpg"].map((name) => path.join(photos, name));
    writePhotos(parent, [...names, path.join(photos2, "d.jpg"), path.join(photos2, "e.jpg")]);
  });

  test.afterEach(() => {
    removeTestImageFolder(parent);
  });

  test("without the choice it keeps the records and the files", async ({ electronApp, mainWindow }) => {
    const filesBefore = readFiles(photos);
    await addScannedFolder(electronApp, mainWindow, photos);
    await expectRecords(mainWindow, photos, 3);
    await clickSidebarLibraryRoot(mainWindow, photos);
    await expectFolderTitle(mainWindow, photos);

    const dialog = await openRemoveQuestion(mainWindow, photos);
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();

    await expect(dialog).toBeHidden();
    await expect(folderRoot(mainWindow, photos)).toBeHidden();
    await expect(mainWindow.locator(".empty-state")).toContainText("Select a folder to view media");
    await expectRecords(mainWindow, photos, 3);
    expect(readFiles(photos)).toEqual(filesBefore);
  });

  test("with the choice it deletes only the records of that folder, by keyboard", async ({
    electronApp,
    mainWindow,
  }) => {
    const filesBefore = [readFiles(photos), readFiles(photos2)];
    await addScannedFolder(electronApp, mainWindow, photos);
    await addScannedFolder(electronApp, mainWindow, photos2);
    await expectRecords(mainWindow, photos, 3);
    await expectRecords(mainWindow, photos2, 2);

    const dialog = await openRemoveQuestion(mainWindow, photos);
    const checkbox = dialog.getByRole("checkbox", { name: "Also delete what the app knows about its 3 files" });
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await tabTo(mainWindow, checkbox);
    await mainWindow.keyboard.press("Space");
    await expect(checkbox).toBeChecked();
    await expect(dialog.getByText("This cannot be undone.")).toBeVisible();
    await mainWindow.keyboard.press("Space");
    await expect(checkbox).not.toBeChecked();
    await expect(dialog.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
    await mainWindow.keyboard.press("Space");
    await expect(checkbox).toBeChecked();
    await tabTo(mainWindow, dialog.getByRole("button", { name: "Remove and delete" }));
    await mainWindow.keyboard.press("Enter");

    await expect(dialog).toBeHidden();
    await expect(folderRoot(mainWindow, photos)).toBeHidden();
    await expect(folderRoot(mainWindow, photos2)).toBeVisible();
    expect(await countRecords(mainWindow, photos)).toBe(0);
    expect(await countRecords(mainWindow, photos2)).toBe(2);
    expect([readFiles(photos), readFiles(photos2)]).toEqual(filesBefore);

    await addScannedFolder(electronApp, mainWindow, photos);
    await expectRecords(mainWindow, photos, 3);
    await expectRecords(mainWindow, photos2, 2);
  });

  test("a folder chosen while records are deleted is refused above the running deletion", async ({
    electronApp,
    mainWindow,
  }) => {
    await addScannedFolder(electronApp, mainWindow, photos);
    await expectRecords(mainWindow, photos, 3);
    // The folder picker stays open until `chooseFolder`, and the deletion never ends.
    await electronApp.evaluate(({ ipcMain }, forgetChannel) => {
      const waitFor = (name: string): Promise<unknown> =>
        new Promise((resolve) => {
          (globalThis as unknown as Record<string, unknown>)[name] = resolve;
        });
      ipcMain.removeHandler("media:select-library-folder");
      ipcMain.handle("media:select-library-folder", () => waitFor("chooseFolder"));
      ipcMain.removeHandler(forgetChannel);
      ipcMain.handle(forgetChannel, () => waitFor("endDeletion"));
    }, FOLDER_RECORDS_IPC_CHANNELS.forget);
    await addFolderButton(mainWindow).click();

    const deletion = await openRemoveQuestion(mainWindow, photos);
    await deletion.getByRole("checkbox").check();
    await deletion.getByRole("button", { name: "Remove and delete" }).click();
    await expect(deletion.getByText("Stopping running work…")).toBeVisible();
    await electronApp.evaluate((_electron, folder) => {
      (globalThis as unknown as { chooseFolder: (path: string) => void }).chooseFolder(folder);
    }, photos2);

    const message = mainWindow.getByRole("dialog", { name: "This folder cannot be added" });
    await expect(message.getByRole("button")).toHaveText(["Close"]);
    // A click fails when another dialog lies above the button.
    await message.getByRole("button", { name: "Close" }).click();
    await expect(message).toBeHidden();
    await expect(deletion).toBeVisible();
    await expect(folderRoot(mainWindow, photos2)).toBeHidden();
  });

  test("Cancel changes nothing, and the choice is off the next time", async ({ electronApp, mainWindow }) => {
    const filesBefore = readFiles(photos);
    await addScannedFolder(electronApp, mainWindow, photos);
    await expectRecords(mainWindow, photos, 3);

    const dialog = await openRemoveQuestion(mainWindow, photos);
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Cancel" }).click();

    await expect(dialog).toBeHidden();
    await expect(folderRoot(mainWindow, photos)).toBeVisible();
    expect(await countRecords(mainWindow, photos)).toBe(3);
    expect(readFiles(photos)).toEqual(filesBefore);

    await openRemoveQuestion(mainWindow, photos);
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
  });
});
