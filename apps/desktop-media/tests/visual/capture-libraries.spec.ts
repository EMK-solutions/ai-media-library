/** Pictures of the library switcher and its dialogs. Not part of `test:visual:capture`. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { expect, saveRoots, test } from "../e2e/fixtures/library-profiles-fixture";
import { mockFolderDialog } from "../e2e/fixtures/mock-dialog";
import { createTestImageFolder, removeTestImageFolder } from "../e2e/fixtures/test-images";
import { LIBRARY_TEXT } from "../../src/renderer/components/library-profiles/library-text";
import { LIBRARY_PROFILE_IPC_CHANNELS, type SwitchLibraryResult } from "../../src/shared/library-profile-ipc";
import { capture, captureBothSizes, mainPanel, prepareWindow, sidebarButton } from "./capture-helpers";

const LONG_NAME = "Grandparents-scanned-photo-albums-1950-1980-restored-archive";
const TEN_NAMES = ["Trips", "Work", "School", "Wedding", "Garden", "Pets", "Scans", "Videos"];

let photos: string;
/** For "Documents", because a folder can be in one library only. */
let documentPhotos: string;

test.beforeAll(() => {
  photos = createTestImageFolder(3);
  documentPhotos = createTestImageFolder(3);
});

test.afterAll(() => {
  removeTestImageFolder(photos);
  removeTestImageFolder(documentPhotos);
});

const switcher = (page: Page) => page.getByRole("complementary").getByRole("button", { name: /^Librar/ });
const menu = (page: Page) => page.getByRole("menu", { name: "Libraries" });
const toggleSidebar = (page: Page, name: "Expand" | "Collapse") =>
  page.getByRole("complementary").getByRole("button", { name, exact: true }).click();

async function createLibrary(page: Page, name: string): Promise<string> {
  const result = await page.evaluate((value) => window.desktopApi.libraryProfiles.create(value), name);
  if (!result.ok) throw new Error(result.message);
  return result.library.id;
}

/** The menu reads the list again when it opens. */
async function reloadList(page: Page): Promise<void> {
  await switcher(page).click();
  await expect(menu(page)).toBeVisible();
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await switcher(page).blur();
}

async function captureMenu(page: Page, name: string): Promise<void> {
  await switcher(page).click();
  await expect(menu(page)).toBeVisible();
  await captureBothSizes(page, name);
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await switcher(page).blur();
}

test("the switcher and its menu", async ({ libraryApp }) => {
  let page = await libraryApp.start();
  await prepareWindow(page);
  await saveRoots(page, [photos]);

  await expect(switcher(page)).toHaveAccessibleName("Libraries");
  await captureBothSizes(page, "01-one-expanded");
  await toggleSidebar(page, "Collapse");
  await captureBothSizes(page, "02-one-collapsed");
  await toggleSidebar(page, "Expand");
  await captureMenu(page, "03-one-menu");

  const documentsId = await createLibrary(page, "Documents");
  page = await libraryApp.switchTo(documentsId);
  await prepareWindow(page);
  await saveRoots(page, [documentPhotos]);
  await expect(switcher(page)).toHaveAccessibleName("Library: Documents");
  await captureBothSizes(page, "04-two-folders");
  await sidebarButton(page, "People").click();
  await captureBothSizes(page, "05-two-people");
  await sidebarButton(page, "Albums").click();
  await toggleSidebar(page, "Collapse");
  await captureBothSizes(page, "06-two-collapsed-albums");
  await toggleSidebar(page, "Expand");
  await sidebarButton(page, "Folders").click();
  await captureMenu(page, "07-two-menu");

  const rename = (name: string): Promise<unknown> =>
    page.evaluate(
      (request) => window.desktopApi.libraryProfiles.rename(request.id, request.name),
      { id: documentsId, name },
    );
  expect(LONG_NAME).toHaveLength(60);
  await rename(LONG_NAME);
  await reloadList(page);
  await captureBothSizes(page, "08-long-name-expanded");
  await toggleSidebar(page, "Collapse");
  await captureBothSizes(page, "09-long-name-collapsed");
  await toggleSidebar(page, "Expand");
  await captureMenu(page, "10-long-name-menu");

  await rename("Documents");
  for (const name of TEN_NAMES) await createLibrary(page, name);
  await reloadList(page);
  await captureMenu(page, "11-ten-menu");

  await libraryApp.app().evaluate(({ ipcMain }, channel) => {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, () => ({
      ok: false,
      reason: "list-unavailable",
      message:
        "The list of libraries could not be read: C:\\Users\\someone\\AppData\\Roaming\\ai-media-library\\libraries.json is damaged, and so is its backup.",
    }));
  }, LIBRARY_PROFILE_IPC_CHANNELS.list);
  await switcher(page).click();
  await expect(menu(page).getByRole("menuitem", { name: "Try again" })).toBeVisible();
  await captureBothSizes(page, "12-failed-list-menu");
});

/** Replaces the switch with a fixed answer. Without one, it never answers. */
async function mockSwitch(app: ElectronApplication, answer: SwitchLibraryResult | null): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, request) => {
      ipcMain.removeHandler(request.channel);
      ipcMain.handle(request.channel, () => request.answer ?? new Promise(() => undefined));
    },
    { channel: LIBRARY_PROFILE_IPC_CHANNELS.switchTo, answer },
  );
}

test("the dialogs", async ({ libraryApp }) => {
  const page = await libraryApp.start();
  await prepareWindow(page);
  await saveRoots(page, [photos]);
  await createLibrary(page, "Documents");
  const dialog = page.getByRole("dialog");
  const cancel = dialog.getByRole("button", { name: "Cancel" });

  const openCreate = async (): Promise<void> => {
    await switcher(page).click();
    await menu(page).getByRole("menuitem", { name: "New library" }).click();
    await expect(dialog).toBeVisible();
  };
  await openCreate();
  await captureBothSizes(page, "13-create-empty");
  await dialog.getByRole("textbox").fill("documents");
  await dialog.getByRole("textbox").press("Enter");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await captureBothSizes(page, "14-create-name-problem");
  await cancel.click();

  const openSwitch = async (): Promise<void> => {
    await switcher(page).click();
    await menu(page).getByRole("menuitemradio", { name: "Documents" }).click();
    await expect(dialog).toBeVisible();
  };
  await openSwitch();
  await captureBothSizes(page, "15-switch");
  await cancel.click();

  const labels = [
    "Scan folder metadata",
    "Detect faces",
    "Analyze photos",
    "Build AI search index",
    "Extract context from folder paths",
    "Group faces by similarity",
    "TV broadcast",
  ];
  await mockSwitch(libraryApp.app(), {
    ok: false,
    reason: "running-work",
    message: "Switching stops the work that is running.",
    runningWork: labels.map((label, index) => ({ id: `${index}`, kind: "job", label, state: "running" })),
  });
  await openSwitch();
  await dialog.getByRole("button", { name: "Open", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Stop work and open" })).toBeVisible();
  await captureBothSizes(page, "16-switch-running-work");
  await cancel.click();

  await mockSwitch(libraryApp.app(), {
    ok: false,
    reason: "cannot-open",
    message:
      "The database file of this library is missing or empty: C:\\Users\\someone\\AppData\\Roaming\\ai-media-library\\libraries\\0f8fad5b-d9cb-469f-a165-70867728950e\\desktop-media.db.",
  });
  await openSwitch();
  await dialog.getByRole("button", { name: "Open", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await captureBothSizes(page, "18-switch-cannot-open");
  await cancel.click();

  // Last, because this dialog cannot be closed.
  await mockSwitch(libraryApp.app(), null);
  await openSwitch();
  await dialog.getByRole("button", { name: "Open", exact: true }).click();
  await expect(dialog.getByRole("status")).toBeVisible();
  await captureBothSizes(page, "17-switch-busy");
});

/** Through the menu, which reads the list again and shows the card. */
async function manageLibraries(page: Page): Promise<Locator> {
  await switcher(page).click();
  await menu(page).getByRole("menuitem", { name: "Manage libraries" }).click();
  const card = page.locator("main details", { has: page.locator("summary", { hasText: "Libraries" }) });
  await expect(card).toHaveAttribute("open", "");
  await expect(card.locator("summary")).toBeFocused();
  return card;
}

async function removeLibrary(page: Page, libraryId: string): Promise<void> {
  const result = await page.evaluate((id) => window.desktopApi.libraryProfiles.remove(id), libraryId);
  if (!result.ok) throw new Error(result.message);
}

test("the libraries in Settings", async ({ libraryApp }) => {
  let page = await libraryApp.start();
  await prepareWindow(page);
  await saveRoots(page, [photos]);
  let card = await manageLibraries(page);
  await expect(card.getByText("Open now")).toBeVisible();
  await captureBothSizes(page, "19-settings-one");

  const documentsId = await createLibrary(page, "Documents");
  await createLibrary(page, LONG_NAME);
  await removeLibrary(page, await createLibrary(page, "Trips"));
  page = await libraryApp.switchTo(documentsId);
  await prepareWindow(page);
  card = await manageLibraries(page);
  await expect(card.getByRole("button", { name: "Restore “Trips”" })).toBeVisible();
  await captureBothSizes(page, "20-settings-three-and-removed");

  const dialog = page.getByRole("dialog");
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await card.getByRole("button", { name: `Remove “${LONG_NAME}”` }).click();
  await expect(dialog).toBeVisible();
  await captureBothSizes(page, "21-settings-remove");
  await cancel.click();

  await createLibrary(page, "Trips");
  card = await manageLibraries(page);
  await card.getByRole("button", { name: "Restore “Trips”" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await captureBothSizes(page, "22-settings-restore-name-taken");
  await cancel.click();

  for (const name of TEN_NAMES.slice(1, 7)) await createLibrary(page, name);
  card = await manageLibraries(page);
  await expect(card.getByRole("button", { name: "New library" })).toBeDisabled();
  await captureBothSizes(page, "23-settings-ten");
  await capture(page, "23-settings-ten-tall", { tall: true });

  await libraryApp.app().evaluate(({ ipcMain }, channel) => {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, () => ({
      ok: false,
      reason: "list-unavailable",
      message:
        "The list of libraries could not be read: C:\\Users\\someone\\AppData\\Roaming\\ai-media-library\\libraries.json is damaged, and so is its backup.",
    }));
  }, LIBRARY_PROFILE_IPC_CHANNELS.list);
  card = await manageLibraries(page);
  await expect(card.getByRole("button", { name: "Try again" })).toBeVisible();
  await captureBothSizes(page, "24-settings-failed-list");
});

/** Opens the app on a library that fails, and checks that no text leaves the box. */
async function captureFailure(page: Page, name: string): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect
    .poll(() => dialog.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBe(0);
  await captureBothSizes(page, name);
}

/** As a text file, so that SQLite refuses it. */
function damage(file: string): void {
  for (const suffix of ["-wal", "-shm"]) fs.rmSync(`${file}${suffix}`, { force: true });
  fs.writeFileSync(file, "This is a text file and no database. ".repeat(100));
}

test("a library that cannot be opened", async ({ libraryApp }) => {
  let page = await libraryApp.start();
  await prepareWindow(page);
  const documentsId = await createLibrary(page, "Documents");
  page = await libraryApp.switchTo(documentsId);
  await libraryApp.quit();
  const database = path.join(libraryApp.userDataPath, "libraries", documentsId, "desktop-media.db");
  fs.renameSync(database, `${database}.away`);

  page = await libraryApp.start("failed");
  await expect(page.getByRole("dialog")).toHaveAccessibleName("Could not open the library “Documents”");
  await captureFailure(page, "25-failed-missing-database");

  // Last on this start, because the answer never comes and every button stays disabled.
  await libraryApp.app().evaluate(({ ipcMain }, channel) => {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, () => new Promise(() => undefined));
  }, LIBRARY_PROFILE_IPC_CHANNELS.reopen);
  await page.getByRole("dialog").getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toBeVisible();
  await captureBothSizes(page, "29-failed-busy");

  for (const name of [LONG_NAME, ...TEN_NAMES.slice(0, 7)]) await createLibrary(page, name);
  await libraryApp.quit();
  page = await libraryApp.start("failed");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Open “/ })).toHaveCount(10 - 1);
  await captureFailure(page, "26-failed-nine-others");
});

test("a damaged database of the only library, and a damaged list", async ({ libraryApp }) => {
  let page = await libraryApp.start();
  await libraryApp.quit();
  const database = path.join(libraryApp.userDataPath, "desktop-media.db");
  const stored = fs.readFileSync(database);
  damage(database);
  page = await libraryApp.start("failed");
  await captureFailure(page, "27-failed-damaged-database");
  await libraryApp.quit();

  fs.writeFileSync(database, stored);
  page = await libraryApp.start();
  await createLibrary(page, "Documents");
  await libraryApp.quit();
  for (const file of ["libraries.json", "libraries.json.bak"]) {
    fs.writeFileSync(path.join(libraryApp.userDataPath, file), "{ damaged");
  }
  page = await libraryApp.start("failed");
  await expect(page.getByRole("dialog").getByRole("button")).toHaveText(["Try again"]);
  await captureFailure(page, "28-failed-damaged-list");
});

/** The notices show above every section, so each state is taken in Folders and in People. */
async function captureNotices(page: Page, name: string, texts: string[]): Promise<void> {
  for (const text of texts) await expect(mainPanel(page).getByText(text)).toBeVisible();
  await expect(mainPanel(page).getByRole("status").filter({ hasText: /librar/i })).toHaveCount(texts.length);
  await captureBothSizes(page, `${name}-folders`);
  await sidebarButton(page, "People").click();
  for (const text of texts) await expect(mainPanel(page).getByText(text)).toBeVisible();
  await captureBothSizes(page, `${name}-people`);
  await sidebarButton(page, "Folders").click();
}

test("the notices", async ({ libraryApp }) => {
  let page = await libraryApp.start();
  await prepareWindow(page);
  const documentsId = await createLibrary(page, "Documents");
  page = await libraryApp.switchTo(documentsId);
  await prepareWindow(page);
  await saveRoots(page, [photos]);
  await libraryApp.quit();

  const list = path.join(libraryApp.userDataPath, "libraries.json");
  const settings = path.join(libraryApp.userDataPath, "libraries", documentsId, "library-settings.json");
  const goodList = fs.readFileSync(list);
  const goodSettings = fs.readFileSync(settings);
  const newerSettings = JSON.stringify({ ...JSON.parse(goodSettings.toString()), version: 2 });
  /** A damaged list with a good backup, or a folder list that is damaged or of a newer version, or both. */
  const startWith = async (damage: { list?: boolean; folders?: "newer" | "damaged" }): Promise<Page> => {
    await libraryApp.quit();
    fs.writeFileSync(`${list}.bak`, goodList);
    fs.writeFileSync(list, damage.list ? "{ damaged" : goodList);
    fs.writeFileSync(settings, damage.folders === "newer" ? newerSettings : damage.folders ? "{ damaged" : goodSettings);
    const started = await libraryApp.start();
    await prepareWindow(started);
    await expect(switcher(started)).toHaveAccessibleName("Library: Documents");
    return started;
  };

  page = await startWith({ list: true });
  await captureNotices(page, "30-notice-backup", [LIBRARY_TEXT.listFromBackup]);
  await mainPanel(page).getByRole("button", { name: LIBRARY_TEXT.closeMessage }).click();
  await expect(mainPanel(page).getByText(LIBRARY_TEXT.listFromBackup)).toHaveCount(0);

  page = await startWith({ folders: "newer" });
  await captureNotices(page, "31-notice-folders", [LIBRARY_TEXT.foldersNotSaved]);
  // A folder change is not saved, and the newer file keeps its bytes.
  await page.evaluate(async (folder) => {
    const current = await window.desktopApi.getSettings();
    await window.desktopApi.saveSettings({ ...current, libraryRoots: [folder] });
  }, photos);
  expect(fs.readFileSync(settings, "utf-8")).toBe(newerSettings);

  page = await startWith({ list: true, folders: "newer" });
  await captureNotices(page, "32-notice-both", [LIBRARY_TEXT.listFromBackup, LIBRARY_TEXT.foldersNotSaved]);
  await toggleSidebar(page, "Collapse");
  await captureBothSizes(page, "33-notice-both-collapsed");
  await toggleSidebar(page, "Expand");
  // Saved before the app quits, so that the next pictures show "Add library folder".
  const isCollapsed = () => page.evaluate(async () => (await window.desktopApi.getSettings()).sidebarCollapsed);
  await expect.poll(isCollapsed).toBe(false);

  page = await startWith({ folders: "damaged" });
  await captureNotices(page, "35-notice-damaged", [LIBRARY_TEXT.foldersDamaged]);
  page = await startWith({ list: true, folders: "damaged" });
  await captureNotices(page, "36-notice-damaged-and-backup", [LIBRARY_TEXT.listFromBackup, LIBRARY_TEXT.foldersDamaged]);
  await mainPanel(page).getByRole("button", { name: LIBRARY_TEXT.closeMessage }).last().click();
  await expect(mainPanel(page).getByText(LIBRARY_TEXT.foldersDamaged)).toHaveCount(0);
  await expect(mainPanel(page).getByText(LIBRARY_TEXT.listFromBackup)).toBeVisible();
});

test("a folder of another library", async ({ libraryApp }) => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "emk-visual-blocked-"));
  try {
    const taken = path.join(parent, "Family-photo-archive-restored-from-old-backup-drives-1950-1980");
    const inside = path.join(taken, "Summer-holidays-at-the-lake");
    fs.mkdirSync(inside, { recursive: true });

    let page = await libraryApp.start();
    await prepareWindow(page);
    await saveRoots(page, [taken]);
    page = await libraryApp.switchTo(await createLibrary(page, "Documents"));
    await prepareWindow(page);
    await mockFolderDialog(libraryApp.app(), inside);
    await page.getByRole("button", { name: "Add library folder" }).click();

    const dialog = page.getByRole("dialog", { name: LIBRARY_TEXT.blockedTitle });
    await expect(dialog).toContainText(taken);
    await expect.poll(() => dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    await captureBothSizes(page, "34-folder-blocked");
  } finally {
    fs.rmSync(parent, { recursive: true, force: true, maxRetries: 5 });
  }
});
