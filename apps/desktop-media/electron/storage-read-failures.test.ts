import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "../src/shared/ipc";
import { __resetSharedSettingsForTesting } from "./library-profiles/shared-settings";
import { readSettings, writeSettings } from "./storage";

const DAMAGED = '{ "libraryRoots": ["/photos/a"], "hideAdv';
const STORED: AppSettings = {
  ...DEFAULT_APP_SETTINGS,
  clientId: "stored-client",
  libraryRoots: ["/photos/a"],
  hideAdvancedSettings: !DEFAULT_APP_SETTINGS.hideAdvancedSettings,
};
const LOCK_CODES = ["EBUSY", "EPERM", "EACCES"];

let userDataPath: string;
let settingsPath: string;

beforeEach(() => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-storage-read-test-"));
  settingsPath = path.join(userDataPath, "media-settings.json");
});

afterEach(() => {
  vi.restoreAllMocks();
  __resetSharedSettingsForTesting();
  fs.rmSync(userDataPath, { recursive: true, force: true });
});

/** Written without the app, so that the app has not read it before, as after a start. */
function storeFile(contents: string = JSON.stringify(STORED)): void {
  fs.writeFileSync(settingsPath, contents);
}

/** The next `times` reads of the settings fail, as when a virus scanner holds the file. */
function lockFile(code: string, times = Number.POSITIVE_INFINITY): void {
  const readFile = fsPromises.readFile;
  let remaining = times;
  const readOrFail = async (file: string, encoding: "utf-8"): Promise<string> => {
    if (file === settingsPath && remaining > 0) {
      remaining -= 1;
      throw Object.assign(new Error(code), { code });
    }
    return readFile(file, encoding);
  };
  vi.spyOn(fsPromises, "readFile").mockImplementation(readOrFail as typeof fsPromises.readFile);
}

function readCopies(): string[] {
  const names = fs.readdirSync(userDataPath).filter((name) => name.startsWith("media-settings.json.damaged-"));
  return names.map((name) => fs.readFileSync(path.join(userDataPath, name), "utf-8"));
}

describe("a missing settings file", () => {
  it("is a first launch: gives the defaults and can be saved", async () => {
    const settings = await readSettings(userDataPath);
    expect(settings).toMatchObject({ libraryRoots: [], hideAdvancedSettings: DEFAULT_APP_SETTINGS.hideAdvancedSettings });

    await writeSettings(userDataPath, { ...settings, libraryRoots: ["/photos/new"] });
    expect((await readSettings(userDataPath)).libraryRoots).toEqual(["/photos/new"]);
    expect(readCopies()).toEqual([]);
  });
});

describe("a locked settings file", () => {
  it.each(LOCK_CODES)("is read after a short lock (%s)", async (code) => {
    storeFile();
    lockFile(code, 4);
    expect(await readSettings(userDataPath)).toMatchObject({
      clientId: "stored-client",
      libraryRoots: ["/photos/a"],
      hideAdvancedSettings: STORED.hideAdvancedSettings,
    });
  });

  it.each(LOCK_CODES)("gives an error instead of the defaults when the lock stays (%s)", async (code) => {
    storeFile();
    lockFile(code);
    await expect(readSettings(userDataPath)).rejects.toMatchObject({ code });
  });

  it("is not replaced by a save when its contents were never read", async () => {
    storeFile();
    lockFile("EBUSY");
    const save = writeSettings(userDataPath, { ...DEFAULT_APP_SETTINGS, clientId: "defaults" });
    await expect(save).rejects.toMatchObject({ code: "EBUSY" });
    vi.restoreAllMocks();
    expect(JSON.parse(fs.readFileSync(settingsPath, "utf-8"))).toEqual(STORED);
  });

  it("gives the settings of the last read or save", async () => {
    storeFile();
    await readSettings(userDataPath);
    lockFile("EBUSY");
    const settings = await readSettings(userDataPath);
    expect(settings.libraryRoots).toEqual(["/photos/a"]);

    await writeSettings(userDataPath, { ...settings, libraryRoots: ["/photos/a", "/photos/b"] });
    expect((await readSettings(userDataPath)).libraryRoots).toEqual(["/photos/a", "/photos/b"]);
    vi.restoreAllMocks();
    expect((await readSettings(userDataPath)).libraryRoots).toEqual(["/photos/a", "/photos/b"]);
  });
});

describe("a damaged settings file", () => {
  it.each([DAMAGED, "", "null", "[]", "5"])("is kept as a copy before the first save: %s", async (text) => {
    storeFile(text);
    const settings = await readSettings(userDataPath);
    expect(settings.libraryRoots).toEqual([]);
    expect(fs.readFileSync(settingsPath, "utf-8")).toBe(text);

    await writeSettings(userDataPath, settings);
    await writeSettings(userDataPath, settings);
    expect(readCopies()).toEqual([text]);
  });

  it("is also kept when it was repaired before the save, which holds the defaults", async () => {
    storeFile(DAMAGED);
    const settings = await readSettings(userDataPath);
    storeFile();

    await writeSettings(userDataPath, settings);
    await writeSettings(userDataPath, settings);
    expect(readCopies()).toEqual([JSON.stringify(STORED)]);
  });

  it("can be saved after the user removed it", async () => {
    storeFile(DAMAGED);
    const settings = await readSettings(userDataPath);
    fs.rmSync(settingsPath);

    await writeSettings(userDataPath, { ...settings, libraryRoots: ["/photos/new"] });
    expect((await readSettings(userDataPath)).libraryRoots).toEqual(["/photos/new"]);
    expect(readCopies()).toEqual([]);
  });
});
