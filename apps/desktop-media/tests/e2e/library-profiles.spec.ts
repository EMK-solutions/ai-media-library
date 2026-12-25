import { createHash } from "node:crypto";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import net from "node:net";
import path from "node:path";
import type { Page } from "@playwright/test";
import type { LibraryProfileSummary } from "../../src/shared/library-profile-ipc";
import { recentAlbumsStorageKey } from "../../src/renderer/lib/recent-albums-storage";
import { expect, saveRoots, test } from "./fixtures/library-profiles-fixture";
import { createTestImageFolder, removeTestImageFolder } from "./fixtures/test-images";

const DEFAULT_ID = "default";
const DATABASE_FILE = "desktop-media.db";

interface LibraryContent {
  roots: string[];
  albums: string[];
  people: string[];
}

const photoFolders: string[] = [];

function createPhotoFolder(): string {
  const folder = createTestImageFolder(2);
  photoFolders.push(folder);
  return folder;
}

async function readContent(page: Page): Promise<LibraryContent> {
  return page.evaluate(async () => {
    const [settings, albums, people] = await Promise.all([
      window.desktopApi.getSettings(),
      window.desktopApi.listAlbums(),
      window.desktopApi.listPersonTags(),
    ]);
    return {
      roots: settings.libraryRoots,
      albums: albums.rows.map((album) => album.title),
      people: people.map((person) => person.label),
    };
  });
}

async function createAlbum(page: Page, title: string): Promise<string> {
  return page.evaluate(async (value) => (await window.desktopApi.createAlbum(value)).id, title);
}

async function createLibrary(page: Page, name: string): Promise<LibraryProfileSummary> {
  const result = await page.evaluate((value) => window.desktopApi.libraryProfiles.create(value), name);
  if (!result.ok) throw new Error(result.message);
  return result.library;
}

async function listLibraries(page: Page): Promise<LibraryProfileSummary[]> {
  const result = await page.evaluate(() => window.desktopApi.libraryProfiles.list());
  if (!result.ok) throw new Error(result.message);
  return result.libraries;
}

/** The stored recent albums. null until the window has loaded them. */
async function readStoredRecentAlbums(page: Page, libraryId: string): Promise<string[] | null> {
  const key = recentAlbumsStorageKey(libraryId);
  const stored = await page.evaluate((storageKey) => window.localStorage.getItem(storageKey), key);
  return stored === null ? null : (JSON.parse(stored) as string[]);
}

function readRootsFile(...segments: string[]): string[] {
  const text = fs.readFileSync(path.join(...segments), "utf8");
  return (JSON.parse(text) as { libraryRoots: string[] }).libraryRoots;
}

/** Every file of the folder with a hash of its bytes. */
function snapshotFiles(folder: string): Record<string, string> {
  const files = fs
    .readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => fs.statSync(path.join(folder, name)).isFile())
    .sort();
  return Object.fromEntries(
    files.map((name) => [
      name,
      createHash("sha256").update(fs.readFileSync(path.join(folder, name))).digest("hex"),
    ]),
  );
}

async function findFreePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "0.0.0.0", resolve);
  });
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

test.describe("Libraries", () => {
  test.afterEach(async ({ libraryApp }) => {
    await libraryApp.quit();
    photoFolders.splice(0).forEach(removeTestImageFolder);
  });

  test("an existing install keeps its data next to a second library", async ({ libraryApp }) => {
    const { userDataPath } = libraryApp;
    const folderA = createPhotoFolder();
    const folderB = createPhotoFolder();

    let page = await libraryApp.start();
    expect(fs.existsSync(path.join(userDataPath, "libraries.json"))).toBe(false);
    await saveRoots(page, [folderA]);
    const albumId = await createAlbum(page, "Family album");
    await page.evaluate(() => window.desktopApi.createPersonTag("Anna"));
    await page.getByRole("button", { name: "Albums" }).click();
    const mainPanel = page.locator("main.main-panel");
    await mainPanel.getByRole("button", { name: "Family album" }).click();
    await expect(mainPanel.getByRole("heading", { name: "Family album" })).toBeVisible();
    await expect.poll(() => readStoredRecentAlbums(page, DEFAULT_ID)).toEqual([albumId]);

    const documents = await createLibrary(page, "Documents");
    expect((await listLibraries(page)).map((library) => library.id)).toEqual([DEFAULT_ID, documents.id]);

    page = await libraryApp.switchTo(documents.id);
    expect(await readContent(page)).toEqual({ roots: [], albums: [], people: [] });
    await expect.poll(() => readStoredRecentAlbums(page, documents.id)).toEqual([]);
    await saveRoots(page, [folderB]);
    await createAlbum(page, "Invoices");
    expect(readRootsFile(documents.folderPath, "library-settings.json")).toEqual([folderB]);
    expect(readRootsFile(userDataPath, "media-settings.json")).toEqual([folderA]);

    page = await libraryApp.switchTo(DEFAULT_ID);
    expect(await readContent(page)).toEqual({
      roots: [folderA],
      albums: ["Family album"],
      people: ["Anna"],
    });
    await expect.poll(() => readStoredRecentAlbums(page, DEFAULT_ID)).toEqual([albumId]);
    await page.getByRole("button", { name: "Albums" }).click();
    const sidebar = page.getByRole("complementary");
    await sidebar.getByRole("button", { name: "RECENT", exact: true }).click();
    await expect(sidebar.getByRole("button", { name: "Family album" })).toBeVisible();
    expect(fs.existsSync(path.join(userDataPath, DATABASE_FILE))).toBe(true);
    expect(fs.existsSync(path.join(documents.folderPath, DATABASE_FILE))).toBe(true);
  });

  test("running work needs a confirmation before a switch", async ({ libraryApp }) => {
    const folder = createPhotoFolder();
    const port = await findFreePort();
    let page = await libraryApp.start();
    const documents = await createLibrary(page, "Documents");
    const listFile = path.join(libraryApp.userDataPath, "libraries.json");
    const listBefore = fs.readFileSync(listFile);
    const broadcast = await page.evaluate(
      (request) => window.desktopApi.startTvBroadcast(request),
      { folderPath: folder, port },
    );
    expect(broadcast).toMatchObject({ ok: true, status: { active: true, port } });

    const refused = await page.evaluate(
      (libraryId) => window.desktopApi.libraryProfiles.switchTo(libraryId),
      documents.id,
    );
    expect(refused).toMatchObject({
      ok: false,
      reason: "running-work",
      runningWork: [{ kind: "tv-broadcast", state: "running" }],
    });
    expect(fs.readFileSync(listFile).equals(listBefore)).toBe(true);
    const status = await page.evaluate(() => window.desktopApi.getTvBroadcastStatus());
    expect(status.active).toBe(true);

    page = await libraryApp.switchTo(documents.id, { stopRunningWork: true });
    expect((await listLibraries(page)).find((library) => library.isOpen)?.id).toBe(documents.id);
  });

  test("a removed library keeps its files and can be restored", async ({ libraryApp }) => {
    let page = await libraryApp.start();
    const documents = await createLibrary(page, "Documents");
    const remove = (libraryId: string) =>
      page.evaluate((id) => window.desktopApi.libraryProfiles.remove(id), libraryId);

    page = await libraryApp.switchTo(documents.id);
    await createAlbum(page, "Invoices");
    expect(await remove(DEFAULT_ID)).toMatchObject({ ok: false, reason: "default-library" });
    expect(await remove(documents.id)).toMatchObject({ ok: false, reason: "library-in-use" });

    page = await libraryApp.switchTo(DEFAULT_ID);
    const filesBefore = snapshotFiles(documents.folderPath);
    expect(Object.keys(filesBefore)).toContain(DATABASE_FILE);
    expect(await remove(documents.id)).toMatchObject({ ok: true });
    expect(snapshotFiles(documents.folderPath)).toEqual(filesBefore);
    const refused = await page.evaluate(
      (libraryId) => window.desktopApi.libraryProfiles.switchTo(libraryId),
      documents.id,
    );
    expect(refused).toMatchObject({ ok: false, reason: "unknown-library" });

    const restored = await page.evaluate(
      (libraryId) => window.desktopApi.libraryProfiles.restore(libraryId),
      documents.id,
    );
    expect(restored).toMatchObject({ ok: true, library: { name: "Documents", removedAt: null } });
    page = await libraryApp.switchTo(documents.id);
    expect((await readContent(page)).albums).toEqual(["Invoices"]);
  });

  test("another library can be opened when one cannot", async ({ libraryApp }) => {
    let page = await libraryApp.start();
    const documents = await createLibrary(page, "Documents");
    await libraryApp.switchTo(documents.id);
    await libraryApp.quit();
    const databaseFile = path.join(documents.folderPath, DATABASE_FILE);
    fs.renameSync(databaseFile, `${databaseFile}.moved`);

    page = await libraryApp.start("failed");
    const openLibrary = (await listLibraries(page)).find((library) => library.isOpen);
    expect(openLibrary?.id).toBe(documents.id);
    const travel = await createLibrary(page, "Travel");
    expect((await listLibraries(page)).map((library) => library.id)).toContain(travel.id);
    expect(fs.existsSync(databaseFile)).toBe(false);

    page = await libraryApp.switchTo(DEFAULT_ID);
    expect((await listLibraries(page)).find((library) => library.isOpen)?.id).toBe(DEFAULT_ID);
    expect(fs.existsSync(databaseFile)).toBe(false);
  });
});
