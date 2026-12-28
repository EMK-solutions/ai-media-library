import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { exiftool } from "exiftool-vendored";
import { expect, test } from "./fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainPanel, pageTitle, sidebarButton } from "./fixtures/desktop-sidebar";
import { mockFolderDialog } from "./fixtures/mock-dialog";
import { removeTestImageFolder } from "./fixtures/test-images";

const PHOTOS = path.resolve(__dirname, "../../test-assets/e2e-photos");

test.afterAll(async () => {
  await exiftool.end();
});

const scan = (page: Page, folderPath: string): Promise<unknown> =>
  page.evaluate((folder) => window.desktopApi.scanFolderMetadata({ folderPath: folder, recursive: false }), folderPath);

const rate = (page: Page, sourcePath: string, starRating: number): Promise<unknown> =>
  page.evaluate((request) => window.desktopApi.setMediaItemStarRating(request), { sourcePath, starRating });

const readStars = (page: Page, sourcePath: string): Promise<number | null> =>
  page.evaluate(async (p) => (await window.desktopApi.getMediaItemsByPaths([p]))[p]?.starRating ?? null, sourcePath);

/** As another program does. */
async function rateOutside(filePath: string, starRating: number): Promise<void> {
  await exiftool.write(filePath, { "XMP:Rating": starRating } as Record<string, number>, {
    writeArgs: ["-overwrite_original"],
  });
}

test("ratings from the app survive scans, and changed files are listed for review", async ({ electronApp, mainWindow }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-ratings-"));
  try {
    const files = fs.readdirSync(PHOTOS).filter((name) => name.endsWith(".jpg")).slice(0, 3);
    expect(files).toHaveLength(3);
    for (const name of files) fs.copyFileSync(path.join(PHOTOS, name), path.join(folder, name));
    await mockFolderDialog(electronApp, folder);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();
    await clickSidebarLibraryRoot(mainWindow, folder);
    await scan(mainWindow, folder);
    const paths = await mainWindow.evaluate(
      async (f) => (await window.desktopApi.listFolderImages(f)).map((image) => image.path),
      folder,
    );
    await expect.poll(async () => Promise.all(paths.map((p) => readStars(mainWindow, p)))).toHaveLength(3);
    const [kept, replaced, touched] = paths as [string, string, string];

    for (const p of paths) await rate(mainWindow, p, 4);
    await rateOutside(kept, 2);
    await rateOutside(replaced, 5);
    fs.utimesSync(touched, new Date(), new Date(Date.now() + 5_000));
    await scan(mainWindow, folder);

    await mainWindow.getByRole("button", { name: "Review 2 ratings" }).click();
    await expect(pageTitle(mainWindow, "Ratings to review")).toBeVisible();
    for (const p of paths) expect(await readStars(mainWindow, p)).toBe(4);

    const page = mainPanel(mainWindow);
    await expect(page.getByRole("group")).toHaveCount(2);
    await page.getByRole("group", { name: path.basename(replaced) }).getByRole("button", { name: "Use the file's 5 stars" }).click();
    await expect(page.getByRole("group")).toHaveCount(1);
    await page.getByRole("button", { name: "Keep mine 4 stars" }).click();
    await expect(page.getByText(/^No ratings to review\./)).toBeVisible();
    expect(await readStars(mainWindow, replaced)).toBe(5);

    await scan(mainWindow, folder);
    await sidebarButton(mainWindow, "Folders").click();
    await sidebarButton(mainWindow, "Ratings to review").click();
    await expect(page.getByText(/^No ratings to review\./)).toBeVisible();
    expect(await readStars(mainWindow, kept)).toBe(4);
  } finally {
    removeTestImageFolder(folder);
  }
});

test("ratings follow a moved photo and do not go to another one with its name", async ({ electronApp, mainWindow }) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-ratings-"));
  try {
    const [first, second] = fs.readdirSync(PHOTOS).filter((name) => name.endsWith(".jpg")) as [string, string];
    const from = path.join(root, "from");
    const to = path.join(root, "to");
    for (const folder of [from, to]) fs.mkdirSync(folder);
    fs.copyFileSync(path.join(PHOTOS, first), path.join(from, "photo.jpg"));
    fs.copyFileSync(path.join(PHOTOS, second), path.join(to, "other.jpg"));
    await mockFolderDialog(electronApp, root);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();
    await clickSidebarLibraryRoot(mainWindow, root);
    await scan(mainWindow, from);
    const pathIn = (folder: string, name: string): Promise<string> =>
      mainWindow.evaluate(
        async ([f, n]) => (await window.desktopApi.listFolderImages(f!)).find((image) => image.name === n)!.path,
        [folder, name],
      );
    const oldPath = await pathIn(from, "photo.jpg");
    await rate(mainWindow, oldPath, 5);

    fs.renameSync(path.join(from, "photo.jpg"), path.join(to, "photo.jpg"));
    await scan(mainWindow, from);
    fs.copyFileSync(path.join(PHOTOS, second), path.join(from, "photo.jpg"));
    await scan(mainWindow, from);
    await scan(mainWindow, to);
    await scan(mainWindow, from);

    expect(await readStars(mainWindow, await pathIn(to, "photo.jpg"))).toBe(5);
    expect((await readStars(mainWindow, oldPath)) ?? 0).toBe(0);
  } finally {
    removeTestImageFolder(root);
  }
});

test("a renamed photo keeps its rating in scans for changes only", async ({ electronApp, mainWindow }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-ratings-"));
  try {
    const [first, second] = fs.readdirSync(PHOTOS).filter((name) => name.endsWith(".jpg")) as [string, string];
    fs.copyFileSync(path.join(PHOTOS, first), path.join(folder, "deleted.jpg"));
    fs.copyFileSync(path.join(PHOTOS, second), path.join(folder, "renamed.jpg"));
    await mockFolderDialog(electronApp, folder);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();
    await clickSidebarLibraryRoot(mainWindow, folder);
    await scan(mainWindow, folder);
    const listed = await mainWindow.evaluate(async (f) => window.desktopApi.listFolderImages(f), folder);
    const pathOf = (name: string): string => listed.find((image) => image.name === name)!.path;
    await rate(mainWindow, pathOf("deleted.jpg"), 3);
    await rate(mainWindow, pathOf("renamed.jpg"), 5);
    const scanChanges = (): Promise<unknown> =>
      mainWindow.evaluate(
        (f) => window.desktopApi.scanFolderMetadata({ folderPath: f, recursive: true, scanScope: "incremental" }),
        folder,
      );

    fs.rmSync(path.join(folder, "deleted.jpg"));
    await scanChanges();
    fs.renameSync(path.join(folder, "renamed.jpg"), path.join(folder, "deleted.jpg"));
    await scanChanges();
    await scanChanges();

    expect(await readStars(mainWindow, pathOf("deleted.jpg"))).toBe(5);
  } finally {
    removeTestImageFolder(folder);
  }
});

test("photos that swap names keep their ratings", async ({ electronApp, mainWindow }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-ratings-"));
  try {
    const [first, second] = fs.readdirSync(PHOTOS).filter((name) => name.endsWith(".jpg")) as [string, string];
    fs.copyFileSync(path.join(PHOTOS, first), path.join(folder, "one.jpg"));
    fs.copyFileSync(path.join(PHOTOS, second), path.join(folder, "two.jpg"));
    await mockFolderDialog(electronApp, folder);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();
    await clickSidebarLibraryRoot(mainWindow, folder);
    await scan(mainWindow, folder);
    const listed = await mainWindow.evaluate(async (f) => window.desktopApi.listFolderImages(f), folder);
    const pathOf = (name: string): string => listed.find((image) => image.name === name)!.path;
    await rate(mainWindow, pathOf("one.jpg"), 3);
    await rate(mainWindow, pathOf("two.jpg"), 5);
    const scanChanges = (): Promise<unknown> =>
      mainWindow.evaluate(
        (f) => window.desktopApi.scanFolderMetadata({ folderPath: f, recursive: true, scanScope: "incremental" }),
        folder,
      );

    fs.renameSync(path.join(folder, "one.jpg"), path.join(folder, "x"));
    fs.renameSync(path.join(folder, "two.jpg"), path.join(folder, "one.jpg"));
    fs.renameSync(path.join(folder, "x"), path.join(folder, "two.jpg"));
    await scanChanges();
    await scanChanges();

    expect(await readStars(mainWindow, pathOf("one.jpg"))).toBe(5);
    expect(await readStars(mainWindow, pathOf("two.jpg"))).toBe(3);
  } finally {
    removeTestImageFolder(folder);
  }
});

test("a rating that cannot be saved in the file is listed", async ({ electronApp, mainWindow }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-ratings-"));
  try {
    const source = fs.readdirSync(PHOTOS).find((name) => name.endsWith(".jpg"))!;
    fs.copyFileSync(path.join(PHOTOS, source), path.join(folder, "photo.jpg"));
    await mockFolderDialog(electronApp, folder);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();
    await clickSidebarLibraryRoot(mainWindow, folder);
    await scan(mainWindow, folder);
    const photo = await mainWindow.evaluate(
      async (f) => (await window.desktopApi.listFolderImages(f))[0]!.path,
      folder,
    );
    await rate(mainWindow, photo, 3);
    await mainWindow.evaluate(async () => {
      const settings = await window.desktopApi.getSettings();
      await window.desktopApi.saveSettings({
        ...settings,
        folderScanning: { ...settings.folderScanning, writeEmbeddedMetadataOnUserEdit: true },
      });
    });
    // No image, so ExifTool refuses to write into it.
    const original = fs.readFileSync(photo);
    fs.writeFileSync(photo, "damaged");
    await rate(mainWindow, photo, 5).catch(() => undefined);
    expect(await readStars(mainWindow, photo)).toBe(5);

    await sidebarButton(mainWindow, "Ratings to review").click();
    const page = mainPanel(mainWindow);
    await expect(page.getByText("Not saved in the file")).toBeVisible();
    fs.writeFileSync(photo, original);
    await page.getByRole("button", { name: "Save again" }).click();
    await expect(page.getByText(/^No ratings to review\./)).toBeVisible({ timeout: 30_000 });
    const tags = (await exiftool.read(photo)) as { Rating?: number };
    expect(tags.Rating).toBe(5);
  } finally {
    removeTestImageFolder(folder);
  }
});
