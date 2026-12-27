import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import {
  createLibrary,
  createPhotoFolder,
  expect,
  findFreePort,
  listLibraries,
  removePhotoFolders,
  saveRoots,
  test,
} from "./fixtures/library-profiles-fixture";
import { mainPanel, setSidebarLayout, sidebarButton } from "./fixtures/desktop-sidebar";
import {
  addFolderButton,
  chooseLibrary,
  folderRoot,
  libraryMenu,
  switcher,
  tabTo,
  watchFolderScan,
} from "./fixtures/library-ui-helpers";
import { mockFolderDialog } from "./fixtures/mock-dialog";

const DATABASE_FILE = "desktop-media.db";

async function readRoots(page: Page): Promise<string[]> {
  return page.evaluate(async () => (await window.desktopApi.getSettings()).libraryRoots);
}

test.describe("Libraries in the window", () => {
  test.afterEach(async ({ libraryApp }) => {
    await libraryApp.quit();
    removePhotoFolders();
  });

  test("a new library starts empty, gets a folder, and switching back shows the first one", async ({
    libraryApp,
  }) => {
    const firstFolder = createPhotoFolder();
    const secondFolder = createPhotoFolder();
    let page = await libraryApp.start();
    await saveRoots(page, [firstFolder]);
    await expect(folderRoot(page, firstFolder)).toBeVisible();

    await expect(switcher(page)).toHaveAccessibleName("Libraries");
    await switcher(page).click();
    await libraryMenu(page).getByRole("menuitem", { name: "New library" }).click();
    const create = page.getByRole("dialog", { name: "New library" });
    await create.getByRole("textbox", { name: "Library name" }).fill("Documents");
    page = await libraryApp.restartAfter(() => create.getByRole("button", { name: "Create and open" }).click());

    await expect(switcher(page)).toHaveAccessibleName("Library: Documents");
    await expect(addFolderButton(page)).toBeVisible();
    await expect(folderRoot(page, firstFolder)).toHaveCount(0);
    expect(await readRoots(page)).toEqual([]);
    await sidebarButton(page, "People").click();
    await expect(mainPanel(page).getByText("No person tags yet.")).toBeVisible();

    await setSidebarLayout(page, "Icons only");
    await expect(switcher(page)).toHaveAccessibleName("Library: Documents");
    await expect(switcher(page).getByText("Documents")).toBeVisible();
    await setSidebarLayout(page, "Expanded");

    await sidebarButton(page, "Folders").click();
    await mockFolderDialog(libraryApp.app(), secondFolder);
    const scanEnded = await watchFolderScan(page);
    await addFolderButton(page).click();
    await expect(folderRoot(page, secondFolder)).toBeVisible();
    await scanEnded();

    const defaultName = "My library";
    const question = await chooseLibrary(page, defaultName);
    page = await libraryApp.restartAfter(() =>
      question.getByRole("button", { name: "Open", exact: true }).click(),
    );
    await expect(switcher(page)).toHaveAccessibleName(`Library: ${defaultName}`);
    await expect(folderRoot(page, firstFolder)).toBeVisible();
    await expect(folderRoot(page, secondFolder)).toHaveCount(0);
  });

  test("the switch question names running work, which Cancel keeps running", async ({ libraryApp }) => {
    const folder = createPhotoFolder();
    const port = await findFreePort();
    let page = await libraryApp.start();
    await createLibrary(page, "Documents");
    const listFile = path.join(libraryApp.userDataPath, "libraries.json");
    const listBefore = fs.readFileSync(listFile);
    const broadcast = await page.evaluate(
      (request) => window.desktopApi.startTvBroadcast(request),
      { folderPath: folder, port },
    );
    expect(broadcast).toMatchObject({ ok: true });

    const askWithRunningWork = async (): Promise<void> => {
      const question = await chooseLibrary(page, "Documents");
      await question.getByRole("button", { name: "Open", exact: true }).click();
      await expect(question.getByRole("listitem")).toHaveText(["TV broadcast"]);
      await expect(question.getByRole("button", { name: "Stop work and open" })).toBeEnabled();
    };
    await askWithRunningWork();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(switcher(page)).toBeFocused();
    expect((await page.evaluate(() => window.desktopApi.getTvBroadcastStatus())).active).toBe(true);
    expect(fs.readFileSync(listFile).equals(listBefore)).toBe(true);

    await askWithRunningWork();
    page = await libraryApp.restartAfter(() =>
      page.getByRole("dialog").getByRole("button", { name: "Stop work and open" }).click(),
    );
    await expect(switcher(page)).toHaveAccessibleName("Library: Documents");
  });

  test("a folder of another library is refused until that library is removed", async ({ libraryApp }) => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-blocked-"));
    try {
      const family = path.join(parent, "family");
      const summer = path.join(family, "summer");
      fs.mkdirSync(summer, { recursive: true });
      const tripsFolder = createPhotoFolder();
      const freshFolder = createPhotoFolder();

      let page = await libraryApp.start();
      await saveRoots(page, [family]);
      const trips = await createLibrary(page, "Trips");
      const documents = await createLibrary(page, "Documents");
      page = await libraryApp.switchTo(trips.id);
      await saveRoots(page, [tripsFolder]);
      page = await libraryApp.switchTo(documents.id);

      const blocked = page.getByRole("dialog", { name: "This folder cannot be added" });
      const expectRefused = async (folder: string, message: string): Promise<void> => {
        await mockFolderDialog(libraryApp.app(), folder);
        await addFolderButton(page).click();
        await expect(blocked).toContainText(message);
        await blocked.getByRole("button", { name: "Cancel" }).click();
        await expect(blocked).toHaveCount(0);
        await expect(folderRoot(page, folder)).toHaveCount(0);
        expect(await readRoots(page)).toEqual([]);
      };
      const ofFirst = 'which belongs to the library "My library".';
      await expectRefused(family, 'This folder is already in the library "My library".');
      await expectRefused(parent, `This folder contains ${family}, ${ofFirst}`);
      await expectRefused(summer, `This folder is inside ${family}, ${ofFirst}`);
      await expectRefused(tripsFolder, 'This folder is already in the library "Trips".');

      const removed = await page.evaluate((id) => window.desktopApi.libraryProfiles.remove(id), trips.id);
      expect(removed).toMatchObject({ ok: true });
      // The folder dialog still answers with the folder of "Trips".
      await addFolderButton(page).click();
      await expect(folderRoot(page, tripsFolder)).toBeVisible();
      await expect(blocked).toHaveCount(0);
      // The window saves the added folder a moment later, which must not overwrite the next save.
      await expect.poll(() => readRoots(page)).toEqual([tripsFolder]);

      // Automation cannot go around the check: only the folder of no other library is stored.
      await page.evaluate(
        async (libraryRoots) => {
          const settings = await window.desktopApi.getSettings();
          await window.desktopApi.saveSettings({ ...settings, libraryRoots });
        },
        [family, freshFolder],
      );
      await expect(folderRoot(page, freshFolder)).toBeVisible();
      await expect(folderRoot(page, family)).toHaveCount(0);
      await expect.poll(() => readRoots(page)).toEqual([freshFolder]);
    } finally {
      await libraryApp.quit();
      fs.rmSync(parent, { recursive: true, force: true, maxRetries: 5 });
    }
  });

  test("a library that cannot be opened can be retried or left", async ({ libraryApp }) => {
    let page = await libraryApp.start();
    const documents = await createLibrary(page, "Documents");
    await libraryApp.switchTo(documents.id);
    await libraryApp.quit();
    const databaseFile = path.join(documents.folderPath, DATABASE_FILE);
    fs.renameSync(databaseFile, `${databaseFile}.moved`);

    const expectFailure = async (): Promise<void> => {
      const failure = page.getByRole("dialog", { name: "Could not open the library “Documents”" });
      await expect(failure).toContainText("The database file of this library is missing or empty");
      await expect(failure).toContainText(documents.id);
    };
    page = await libraryApp.start("failed");
    await expectFailure();
    page = await libraryApp.restartAfter(
      () => page.getByRole("dialog").getByRole("button", { name: "Try again" }).click(),
      "failed",
    );
    await expectFailure();
    expect(fs.existsSync(databaseFile)).toBe(false);

    page = await libraryApp.restartAfter(() =>
      page.getByRole("dialog").getByRole("button", { name: "Open “My library”" }).click(),
    );
    await expect(switcher(page)).toHaveAccessibleName("Library: My library");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(fs.existsSync(databaseFile)).toBe(false);
  });

  test("libraries are renamed, removed and restored in Settings by keyboard", async ({ libraryApp }) => {
    let page = await libraryApp.start();
    const documents = await createLibrary(page, "Documents");
    await createLibrary(page, "Trips");
    page = await libraryApp.switchTo(documents.id);
    await expect(switcher(page)).toHaveAccessibleName("Library: Documents");

    await switcher(page).focus();
    await page.keyboard.press("Enter");
    await expect(libraryMenu(page).getByRole("menuitemradio", { name: "Documents" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(libraryMenu(page).getByRole("menuitem", { name: "Manage libraries" })).toBeFocused();
    await page.keyboard.press("Enter");

    const card = page.locator("main details", { has: page.locator("summary", { hasText: "Libraries" }) });
    const summary = card.locator("summary");
    await expect(summary).toBeFocused();
    const button = (name: string) => card.getByRole("button", { name, exact: true });
    const openRow = card.getByRole("listitem").filter({ hasText: "Open now" });
    await expect(openRow).toContainText("Documents");
    await expect(button("Remove “Trips”")).toBeVisible();
    await expect(openRow.getByRole("button", { name: /^Remove / })).toHaveCount(0);

    const dialog = page.getByRole("dialog");
    await tabTo(page, button("Rename “Documents”"));
    await page.keyboard.press("Enter");
    const nameField = dialog.getByRole("textbox", { name: "Library name" });
    await expect(nameField).toBeFocused();
    await page.keyboard.type("Papers");
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(openRow).toContainText("Papers");
    await expect(switcher(page)).toHaveAccessibleName("Library: Papers");
    await expect(button("Rename “Papers”")).toBeFocused();

    await tabTo(page, button("Remove “Trips”"));
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await tabTo(page, dialog.getByRole("button", { name: "Remove", exact: true }));
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(button("Restore “Trips”")).toBeVisible();
    await expect(button("Remove “Trips”")).toHaveCount(0);
    await expect(summary).toBeFocused();

    await tabTo(page, button("Restore “Trips”"));
    await page.keyboard.press("Enter");
    await expect(button("Remove “Trips”")).toBeVisible();
    await expect(button("Restore “Trips”")).toHaveCount(0);
    await expect(summary).toBeFocused();
    expect((await listLibraries(page)).map((library) => [library.name, library.removedAt])).toEqual([
      ["My library", null],
      ["Papers", null],
      ["Trips", null],
    ]);
  });

  test("damaged library files are announced and the newer folder list stays", async ({ libraryApp }) => {
    const folder = createPhotoFolder();
    const addedFolder = createPhotoFolder();
    let page = await libraryApp.start();
    const documents = await createLibrary(page, "Documents");
    page = await libraryApp.switchTo(documents.id);
    await saveRoots(page, [folder]);
    await libraryApp.quit();

    const listFile = path.join(libraryApp.userDataPath, "libraries.json");
    const settingsFile = path.join(documents.folderPath, "library-settings.json");
    fs.copyFileSync(listFile, `${listFile}.bak`);
    fs.writeFileSync(listFile, "{ damaged");
    const stored = JSON.parse(fs.readFileSync(settingsFile, "utf8")) as Record<string, unknown>;
    const newer = JSON.stringify({ ...stored, version: 2 });
    fs.writeFileSync(settingsFile, newer);

    page = await libraryApp.start();
    const main = mainPanel(page);
    await expect(
      main.getByText(
        "The list of libraries was damaged and was loaded from its backup. The last change to it may be missing.",
      ),
    ).toBeVisible();
    await expect(
      main.getByText(
        "The folder list of this library could not be read, so folder changes are not saved. Restart the app. If that does not help, update it.",
      ),
    ).toBeVisible();

    await mockFolderDialog(libraryApp.app(), addedFolder);
    // The window hears of every save, so this shows that the added folder reached one.
    await page.evaluate((added) => {
      const state = window as unknown as { e2eSaved?: boolean };
      window.desktopApi.onSettingsSaved((settings) => {
        if (settings.libraryRoots.includes(added)) state.e2eSaved = true;
      });
    }, addedFolder);
    await addFolderButton(page).click();
    await expect(folderRoot(page, addedFolder)).toBeVisible();
    await page.waitForFunction(() => (window as unknown as { e2eSaved?: boolean }).e2eSaved === true);
    expect(fs.readFileSync(settingsFile, "utf8")).toBe(newer);
  });
});
