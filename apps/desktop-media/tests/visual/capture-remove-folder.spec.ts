/** Pictures of the question before a folder is removed. Not part of `test:visual:capture`. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { addFolderButton, folderRoot, tabTo } from "../e2e/fixtures/library-ui-helpers";
import { expect, test } from "../e2e/fixtures/library-profiles-fixture";
import { mockFolderDialog } from "../e2e/fixtures/mock-dialog";
import {
  FOLDER_RECORDS_IPC_CHANNELS,
  type ForgetFolderRecordsProgress,
  type ForgetFolderRecordsResult,
} from "../../src/shared/folder-records-ipc";
import { captureBothSizes, prepareWindow } from "./capture-helpers";

const ITEM_COUNT = 12_345;
const LONG_PATH = path.join(
  "Family-photo-archive-restored-from-old-backup-drives-1950-1980",
  "Grandparents-and-cousins-at-the-lake-house-every-summer",
  "Scans",
);
const JOBS = [
  "Scan folder metadata",
  "Detect faces",
  "Analyze photos",
  "Build AI search index",
  "Extract context from folder paths",
  "Group faces by similarity",
  "Speech to text",
  "Find duplicate files",
];

let parent: string;

test.beforeAll(() => {
  parent = fs.mkdtempSync(path.join(os.tmpdir(), "emk-visual-remove-"));
  for (const name of ["Family archive", LONG_PATH]) fs.mkdirSync(path.join(parent, name), { recursive: true });
});

test.afterAll(() => {
  fs.rmSync(parent, { recursive: true, force: true, maxRetries: 5 });
});

async function mockCount(app: ElectronApplication, itemCount: number): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, mock) => {
      ipcMain.removeHandler(mock.channel);
      ipcMain.handle(mock.channel, () => ({ ok: true, itemCount: mock.itemCount }));
    },
    { channel: FOLDER_RECORDS_IPC_CHANNELS.count, itemCount },
  );
}

/** Replaces the deletion. Without an answer it sends the progress, if any, and never ends. */
async function mockForget(
  app: ElectronApplication,
  mock: { answer?: ForgetFolderRecordsResult; progress?: ForgetFolderRecordsProgress },
): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, { channels, answer, progress }) => {
      ipcMain.removeHandler(channels.forget);
      ipcMain.handle(channels.forget, (event) => {
        if (progress) event.sender.send(channels.progress, progress);
        if (answer) return answer;
        // Kept in a global, because Electron answers with an error once an open promise is collected.
        return new Promise((resolve) => {
          (globalThis as { openDeletion?: unknown }).openDeletion = resolve;
        });
      });
    },
    { channels: FOLDER_RECORDS_IPC_CHANNELS, ...mock },
  );
}

async function addFolder(app: ElectronApplication, page: Page, folder: string): Promise<void> {
  await mockFolderDialog(app, folder);
  await addFolderButton(page).click();
  await expect(folderRoot(page, folder)).toBeVisible();
}

async function openMenu(page: Page, folder: string): Promise<Locator> {
  await folderRoot(page, folder).click({ button: "right" });
  const entry = page.getByRole("menuitem", { name: "Remove from library" });
  await expect(entry).toBeVisible();
  return entry;
}

async function openQuestion(page: Page, folder: string): Promise<Locator> {
  await (await openMenu(page, folder)).click();
  const dialog = page.getByRole("dialog", { name: `Remove “${folder}”?` });
  await expect(dialog.getByRole("checkbox")).not.toBeChecked();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  return dialog;
}

/** No text leaves the dialog in either size. */
async function captureDialog(page: Page, dialog: Locator, name: string): Promise<void> {
  await expect.poll(() => dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  await captureBothSizes(page, name);
}

test("removing a folder", async ({ libraryApp }) => {
  const page = await libraryApp.start();
  const app = libraryApp.app();
  await prepareWindow(page);
  const folder = path.join(parent, "Family archive");
  const longFolder = path.join(parent, LONG_PATH);
  await addFolder(app, page, folder);
  await addFolder(app, page, longFolder);
  await mockCount(app, ITEM_COUNT);

  await openMenu(page, folder);
  await captureBothSizes(page, "01-menu");
  await page.keyboard.press("Escape");

  let dialog = await openQuestion(page, folder);
  const button = (name: string): Locator => dialog.getByRole("button", { name, exact: true });
  await captureDialog(page, dialog, "02-unchecked");
  await tabTo(page, dialog.getByRole("checkbox"));
  await page.keyboard.press("Space");
  await expect(dialog.getByRole("checkbox")).toBeChecked();
  await captureDialog(page, dialog, "03-checked");

  await mockForget(app, {
    answer: {
      ok: false,
      reason: "running-work",
      message: "Deleting stops the work that is running.",
      runningWork: JOBS.map((label, index) => ({ id: `${index}`, kind: "job", label, state: "running" })),
    },
  });
  await button("Remove and delete").click();
  await expect(button("Stop work and delete")).toBeVisible();
  await captureDialog(page, dialog, "04-running-work");
  await button("Cancel").click();

  await mockForget(app, {
    answer: {
      ok: false,
      reason: "files-busy",
      message: "A photo or video file is still being written. Try again in a moment.",
    },
  });
  dialog = await openQuestion(page, folder);
  await dialog.getByRole("checkbox").check();
  await button("Remove and delete").click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await captureDialog(page, dialog, "05-error");
  await button("Cancel").click();
  await expect(folderRoot(page, folder)).toBeVisible();

  await mockCount(app, 1);
  dialog = await openQuestion(page, longFolder);
  await captureDialog(page, dialog, "06-long-path-one-file");
  await dialog.getByRole("checkbox").check();
  await captureDialog(page, dialog, "07-long-path-checked");
  await button("Cancel").click();
});

// Each on its own start, because these dialogs cannot be closed.
const BUSY_STATES: { name: string; progress?: ForgetFolderRecordsProgress; text: string }[] = [
  { name: "08-stopping-work", text: "Stopping running work…" },
  { name: "09-deleting", progress: { deletedCount: 1_200, totalCount: ITEM_COUNT }, text: "Deleting" },
];

for (const { name, progress, text } of BUSY_STATES) {
  test(`while it deletes: ${name}`, async ({ libraryApp }) => {
    const page = await libraryApp.start();
    const app = libraryApp.app();
    await prepareWindow(page);
    const folder = path.join(parent, "Family archive");
    await addFolder(app, page, folder);
    await mockCount(app, ITEM_COUNT);
    await mockForget(app, { progress });
    const dialog = await openQuestion(page, folder);
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Remove and delete" }).click();
    await expect(dialog.getByText(text)).toBeVisible();
    await captureDialog(page, dialog, name);
    await expect(dialog.getByText(text)).toBeVisible();
  });
}
