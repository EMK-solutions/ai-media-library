import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "../src/shared/ipc";
import {
  __resetActiveLibraryForTesting,
  resolveActiveLibrary,
  setActiveLibraryOpenState,
  type LibraryOpenState,
} from "./library-profiles/active-library";
import { getLibraryNotices } from "./library-profiles/library-notices";
import {
  createInitialRegistry,
  serializeLibraryRegistry,
} from "./library-profiles/registry-format";
import { __resetSharedSettingsForTesting } from "./library-profiles/shared-settings";
import { readSettings, writeSettings } from "./storage";

const NOW = "2026-12-25T10:00:00.000Z";
const ROOTS_A = ["/photos/a"];
const ROOTS_B = ["/photos/b"];

let userDataPath: string;
let settingsPath: string;
let secondDir: string;

beforeEach(async () => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-storage-roots-test-"));
  settingsPath = path.join(userDataPath, "media-settings.json");
  secondDir = path.join(userDataPath, "libraries", "second");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_A }));
});

afterEach(() => {
  __resetActiveLibraryForTesting();
  __resetSharedSettingsForTesting();
  vi.restoreAllMocks();
  fs.rmSync(userDataPath, { recursive: true, force: true });
});

function makeSettings(changes: Partial<AppSettings>): AppSettings {
  return { ...DEFAULT_APP_SETTINGS, clientId: "test-client-id", ...changes };
}

/** Starts again with this library, like an app restart. */
function activateLibrary(id: "default" | "second", openState: LibraryOpenState): void {
  const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: true });
  const second = {
    id: "second",
    name: "Documents",
    dataDir: "libraries/second",
    createdAt: NOW,
    initializedAt: null,
    removedAt: null,
  };
  const text = serializeLibraryRegistry({
    ...initial,
    activeLibraryId: id,
    libraries: [...initial.libraries, second],
  });
  fs.writeFileSync(path.join(userDataPath, "libraries.json"), text);
  __resetActiveLibraryForTesting();
  __resetSharedSettingsForTesting();
  resolveActiveLibrary(userDataPath);
  setActiveLibraryOpenState(openState);
}

function readSharedFile(): Partial<AppSettings> {
  return JSON.parse(fs.readFileSync(settingsPath, "utf-8")) as Partial<AppSettings>;
}

/** The next `times` reads of this file fail, as when a virus scanner holds it. */
function failReads(filePath: string, times: number): void {
  const readFile = fsPromises.readFile;
  let remaining = times;
  const readOrFail = async (file: string, encoding: "utf-8"): Promise<string> => {
    if (file === filePath && remaining > 0) {
      remaining -= 1;
      throw Object.assign(new Error("EBUSY"), { code: "EBUSY" });
    }
    return readFile(file, encoding);
  };
  vi.spyOn(fsPromises, "readFile").mockImplementation(readOrFail as typeof fsPromises.readFile);
}

/** No damaged file can be renamed. Other renames work, so a save would replace the file if it ignored the failure. */
function failCopies(): void {
  const rename = fsPromises.rename;
  vi.spyOn(fsPromises, "rename").mockImplementation(async (from, to) => {
    if (String(to).includes(".damaged-")) {
      throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
    }
    await rename(from, to);
  });
}

function listTempFiles(): string[] {
  const names = fs.readdirSync(userDataPath, { recursive: true }).map(String);
  return names.filter((name) => name.endsWith(".tmp"));
}

describe("settings with a second library", () => {
  it("stores its roots in its own folder and shares the other settings", async () => {
    activateLibrary("second", "open");

    await writeSettings(
      userDataPath,
      makeSettings({ libraryRoots: ROOTS_B, hideAdvancedSettings: false }),
    );

    expect(readSharedFile()).toMatchObject({ libraryRoots: ROOTS_A, hideAdvancedSettings: false });
    expect(await readSettings(userDataPath)).toMatchObject({
      libraryRoots: ROOTS_B,
      hideAdvancedSettings: false,
    });

    activateLibrary("default", "open");
    expect(await readSettings(userDataPath)).toMatchObject({
      libraryRoots: ROOTS_A,
      hideAdvancedSettings: false,
    });
  });

  it.each<LibraryOpenState>(["pending", "failed"])(
    "changes no roots while its database is %s",
    async (openState) => {
      activateLibrary("second", openState);

      await writeSettings(userDataPath, makeSettings({ libraryRoots: [], hideAdvancedSettings: false }));

      expect(readSharedFile()).toMatchObject({ libraryRoots: ROOTS_A, hideAdvancedSettings: false });
      expect(fs.existsSync(path.join(userDataPath, "libraries"))).toBe(false);
    },
  );

  it("does not change the settings object and leaves no temp file", async () => {
    activateLibrary("second", "open");
    const settings = makeSettings({ libraryRoots: [...ROOTS_B] });
    const before = structuredClone(settings);

    await writeSettings(userDataPath, settings);

    expect(settings).toEqual(before);
    expect(fs.existsSync(path.join(secondDir, "library-settings.json"))).toBe(true);
    expect(listTempFiles()).toEqual([]);
  });

  it.each(["missing", "damaged"])("saves when the shared file is %s", async (problem) => {
    activateLibrary("second", "open");
    if (problem === "missing") {
      fs.rmSync(settingsPath);
    } else {
      fs.writeFileSync(settingsPath, "{ damaged");
    }

    await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B }));

    expect(readSharedFile().libraryRoots).toEqual([]);
    expect((await readSettings(userDataPath)).libraryRoots).toEqual(ROOTS_B);
  });

  it("does not replace the shared file when its roots cannot be read", async () => {
    activateLibrary("second", "open");
    const before = fs.readFileSync(settingsPath);
    failReads(settingsPath, 5);

    await expect(
      writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B })),
    ).rejects.toMatchObject({ code: "EBUSY" });

    expect(fs.readFileSync(settingsPath).equals(before)).toBe(true);
    expect(listTempFiles()).toEqual([]);
  });

  describe("when its folder list cannot be read at first", () => {
    let ownFile: string;

    beforeEach(() => {
      ownFile = path.join(secondDir, "library-settings.json");
      fs.mkdirSync(secondDir, { recursive: true });
      fs.writeFileSync(ownFile, JSON.stringify({ version: 1, libraryRoots: ROOTS_B }));
    });

    it("keeps the list when another read succeeds before the auto-save", async () => {
      activateLibrary("second", "pending");
      const before = fs.readFileSync(ownFile);
      failReads(ownFile, 5);

      const rendererSettings = await readSettings(userDataPath);
      setActiveLibraryOpenState("open");
      const backgroundSettings = await readSettings(userDataPath);
      await writeSettings(userDataPath, { ...rendererSettings, hideAdvancedSettings: false });

      expect(rendererSettings.libraryRoots).toEqual([]);
      expect(backgroundSettings.libraryRoots).toEqual(ROOTS_B);
      expect(fs.readFileSync(ownFile).equals(before)).toBe(true);
      expect(readSharedFile()).toMatchObject({ libraryRoots: ROOTS_A, hideAdvancedSettings: false });
    });

    it("reads it after a short lock and can save again", async () => {
      activateLibrary("second", "open");
      failReads(ownFile, 4);

      expect((await readSettings(userDataPath)).libraryRoots).toEqual(ROOTS_B);
      await writeSettings(userDataPath, makeSettings({ libraryRoots: ["/photos/c"] }));

      expect((await readSettings(userDataPath)).libraryRoots).toEqual(["/photos/c"]);
    });

    it("saves the other settings when the read before the save fails", async () => {
      activateLibrary("second", "open");
      const before = fs.readFileSync(ownFile);
      failReads(ownFile, 5);

      await writeSettings(userDataPath, makeSettings({ libraryRoots: [], hideAdvancedSettings: false }));
      await writeSettings(userDataPath, makeSettings({ libraryRoots: [], hideAdvancedSettings: false }));

      expect(fs.readFileSync(ownFile).equals(before)).toBe(true);
      expect(readSharedFile().hideAdvancedSettings).toBe(false);
    });

    it("does not overwrite a damaged list that was repaired in the meantime", async () => {
      activateLibrary("second", "open");
      const repaired = fs.readFileSync(ownFile);
      fs.writeFileSync(ownFile, "{ damaged");
      const rendererSettings = await readSettings(userDataPath);
      fs.writeFileSync(ownFile, repaired);

      await writeSettings(userDataPath, { ...rendererSettings, hideAdvancedSettings: false });
      await writeSettings(userDataPath, { ...rendererSettings, hideAdvancedSettings: false });

      expect(rendererSettings.libraryRoots).toEqual([]);
      expect(fs.readFileSync(ownFile).equals(repaired)).toBe(true);
      expect(readSharedFile().hideAdvancedSettings).toBe(false);
    });

    it("saves normally again after a damaged list was replaced", async () => {
      activateLibrary("second", "open");
      fs.writeFileSync(ownFile, "{ damaged");
      await readSettings(userDataPath);

      await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_A }));
      await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B }));

      expect((await readSettings(userDataPath)).libraryRoots).toEqual(ROOTS_B);
    });

    it("does not retry a read once the list is protected", async () => {
      activateLibrary("second", "open");
      failReads(ownFile, 100);
      const countReads = (): number =>
        vi.mocked(fsPromises.readFile).mock.calls.filter(([file]) => file === ownFile).length;

      await readSettings(userDataPath);
      expect(countReads()).toBe(5);
      await readSettings(userDataPath);
      expect(countReads()).toBe(6);
    });

    it("saves nothing when a damaged list cannot be kept", async () => {
      activateLibrary("second", "open");
      fs.writeFileSync(ownFile, "{ damaged");
      const sharedBefore = fs.readFileSync(settingsPath);
      failCopies();

      const save = writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B }));

      await expect(save).rejects.toMatchObject({ code: "ENOSPC" });
      expect(fs.readFileSync(ownFile, "utf-8")).toBe("{ damaged");
      expect(fs.readFileSync(settingsPath).equals(sharedBefore)).toBe(true);
    });
  });

  it("returns Windows and POSIX roots exactly as saved", async () => {
    const roots = ["C:\\Photos\\2026", "\\\\nas\\share\\photos", "/home/me/photos"];
    activateLibrary("second", "open");

    await writeSettings(userDataPath, makeSettings({ libraryRoots: roots }));

    expect((await readSettings(userDataPath)).libraryRoots).toEqual(roots);
  });
});

describe("settings with the default library", () => {
  it("saves roots while the database is pending", async () => {
    activateLibrary("default", "pending");

    await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B }));

    expect(readSharedFile().libraryRoots).toEqual(ROOTS_B);
  });

  it("keeps the stored roots when the database failed to open", async () => {
    activateLibrary("default", "failed");

    await writeSettings(userDataPath, makeSettings({ libraryRoots: [], hideAdvancedSettings: false }));

    expect(readSharedFile()).toMatchObject({ libraryRoots: ROOTS_A, hideAdvancedSettings: false });
  });
});

describe("folders of another library", () => {
  const FOREIGN = "/photos/foreign";
  let ownFile: string;

  beforeEach(() => {
    ownFile = path.join(secondDir, "library-settings.json");
    fs.mkdirSync(secondDir, { recursive: true });
  });

  function saveOwnRoots(roots: string[]): void {
    fs.writeFileSync(ownFile, JSON.stringify({ version: 1, libraryRoots: roots }));
  }

  function readOwnRoots(): string[] {
    return (JSON.parse(fs.readFileSync(ownFile, "utf-8")) as { libraryRoots: string[] }).libraryRoots;
  }

  it("target shared: leaves out only the new foreign folder", async () => {
    saveOwnRoots([FOREIGN]);
    activateLibrary("default", "open");
    const settings = makeSettings({
      libraryRoots: [...ROOTS_A, `${FOREIGN}/2026`, "/photos/new"],
      hideAdvancedSettings: false,
    });
    const before = structuredClone(settings);

    const saved = await writeSettings(userDataPath, settings);

    const kept = [...ROOTS_A, "/photos/new"];
    expect(saved).toEqual({ ...settings, libraryRoots: kept });
    expect(readSharedFile()).toEqual(saved);
    expect(settings).toEqual(before);
    expect(readOwnRoots()).toEqual([FOREIGN]);
  });

  it("target library-file: leaves out only the new foreign folder", async () => {
    saveOwnRoots(ROOTS_B);
    activateLibrary("second", "open");
    const settings = makeSettings({
      libraryRoots: [...ROOTS_B, ...ROOTS_A, "/photos/new"],
      hideAdvancedSettings: false,
    });

    const saved = await writeSettings(userDataPath, settings);

    const kept = [...ROOTS_B, "/photos/new"];
    expect(saved).toEqual({ ...settings, libraryRoots: kept });
    expect(readOwnRoots()).toEqual(kept);
    expect(readSharedFile()).toMatchObject({ libraryRoots: ROOTS_A, hideAdvancedSettings: false });
  });

  it("checks the first folder of a library without a folder list", async () => {
    activateLibrary("second", "open");

    const saved = await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_A }));

    expect(saved.libraryRoots).toEqual([]);
    expect(readOwnRoots()).toEqual([]);
  });

  it("target keep: checks nothing and returns the settings as given", async () => {
    saveOwnRoots(ROOTS_B);
    activateLibrary("second", "failed");
    const settings = makeSettings({ libraryRoots: ROOTS_A });

    expect(await writeSettings(userDataPath, settings)).toEqual(settings);

    expect(readOwnRoots()).toEqual(ROOTS_B);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each(["default", "second"] as const)("keeps an overlap that is already stored in %s", async (id) => {
    const shared = ["/photos/both", "/photos/a"];
    await writeSettings(userDataPath, makeSettings({ libraryRoots: shared }));
    saveOwnRoots(["/photos/both", "/photos/b"]);
    activateLibrary(id, "open");
    const libraryRoots = id === "default" ? [...shared, "/photos/new"] : ["/photos/both", "/photos/b", "/photos/new"];

    const saved = await writeSettings(userDataPath, makeSettings({ libraryRoots }));

    expect(saved.libraryRoots).toEqual(libraryRoots);
    expect((await readSettings(userDataPath)).libraryRoots).toEqual(libraryRoots);
  });

  it.each(["default", "second"] as const)(
    "reads no list of libraries and resolves no path without a new folder in %s",
    async (id) => {
      saveOwnRoots(["/photos/b", "/photos/b2"]);
      await writeSettings(userDataPath, makeSettings({ libraryRoots: ["/photos/a", "/photos/a2"] }));
      activateLibrary(id, "open");
      const readFileSync = vi.spyOn(fs, "readFileSync");
      const realpath = vi.spyOn(fsPromises, "realpath");
      const remaining = id === "default" ? ["/photos/a2"] : ["/photos/b2"];

      await writeSettings(userDataPath, makeSettings({ libraryRoots: remaining, hideAdvancedSettings: false }));

      expect(readFileSync).not.toHaveBeenCalled();
      expect(realpath).not.toHaveBeenCalled();
      expect((await readSettings(userDataPath)).libraryRoots).toEqual(remaining);
    },
  );

  it.each(["damaged", "without a list"])("drops nothing when the shared file is %s", async (problem) => {
    saveOwnRoots([FOREIGN]);
    activateLibrary("default", "open");
    fs.writeFileSync(settingsPath, problem === "damaged" ? "{ damaged" : '{ "libraryRoots": "x" }');

    const saved = await writeSettings(userDataPath, makeSettings({ libraryRoots: [...ROOTS_A, FOREIGN] }));

    expect(saved.libraryRoots).toEqual([...ROOTS_A, FOREIGN]);
    expect(readSharedFile().libraryRoots).toEqual([...ROOTS_A, FOREIGN]);
  });

  it("leaves out a foreign folder also after a short lock of the shared file", async () => {
    saveOwnRoots([FOREIGN]);
    activateLibrary("default", "open");
    failReads(settingsPath, 1);

    const saved = await writeSettings(userDataPath, makeSettings({ libraryRoots: [...ROOTS_A, FOREIGN] }));

    expect(saved.libraryRoots).toEqual(ROOTS_A);
    expect(readSharedFile().libraryRoots).toEqual(ROOTS_A);
  });

  it("drops nothing when its own folder list is damaged", async () => {
    fs.writeFileSync(ownFile, "{ damaged");
    activateLibrary("second", "open");
    const libraryRoots = [...ROOTS_B, ...ROOTS_A];

    const saved = await writeSettings(userDataPath, makeSettings({ libraryRoots }));

    expect(saved.libraryRoots).toEqual(libraryRoots);
    expect(readOwnRoots()).toEqual(libraryRoots);
  });

  it("drops nothing and leaves the file alone when its own folder list cannot be read", async () => {
    saveOwnRoots(ROOTS_B);
    activateLibrary("second", "open");
    failReads(ownFile, 5);
    const libraryRoots = [...ROOTS_B, ...ROOTS_A];

    const saved = await writeSettings(userDataPath, makeSettings({ libraryRoots, hideAdvancedSettings: false }));

    expect(saved.libraryRoots).toEqual(libraryRoots);
    expect(readOwnRoots()).toEqual(ROOTS_B);
    expect(readSharedFile().hideAdvancedSettings).toBe(false);
  });
});

describe("a damaged folder list", () => {
  const DAMAGED = "{ damaged";
  let ownFile: string;

  beforeEach(() => {
    ownFile = path.join(secondDir, "library-settings.json");
    fs.mkdirSync(secondDir, { recursive: true });
    fs.writeFileSync(ownFile, JSON.stringify({ version: 1, libraryRoots: ROOTS_B }));
  });

  function readCopies(): string[] {
    const names = fs.readdirSync(userDataPath).filter((name) => name.startsWith("media-settings.json.damaged-"));
    return names.map((name) => fs.readFileSync(path.join(userDataPath, name), "utf-8"));
  }

  it.each([
    ["default", DAMAGED, ["settings-damaged", "folders-damaged"]],
    ["default", "null", ["settings-damaged", "folders-damaged"]],
    ["default", '{ "libraryRoots": "x", "hideAdvancedSettings": false }', ["folders-damaged"]],
    ["second", DAMAGED, ["folders-damaged"]],
  ] as const)("in %s is told, also after a save replaced it: %s", async (id, text, notices) => {
    activateLibrary(id, "open");
    expect(await readSettings(userDataPath)).toMatchObject({ libraryRoots: id === "default" ? ROOTS_A : ROOTS_B });
    expect(getLibraryNotices()).toEqual([]);
    fs.writeFileSync(id === "default" ? settingsPath : ownFile, text);

    const settings = await readSettings(userDataPath);
    expect(settings.libraryRoots).toEqual([]);
    expect(getLibraryNotices()).toEqual(notices);

    await writeSettings(userDataPath, { ...settings, libraryRoots: ["/photos/new"] });
    expect((await readSettings(userDataPath)).libraryRoots).toEqual(["/photos/new"]);
    expect(getLibraryNotices()).toEqual(notices);
  });

  it("of another library only tells about the shared settings", async () => {
    fs.writeFileSync(settingsPath, DAMAGED);
    activateLibrary("second", "open");

    expect((await readSettings(userDataPath)).libraryRoots).toEqual(ROOTS_B);
    expect(getLibraryNotices()).toEqual(["settings-damaged"]);
  });

  it("is not told for a missing or unreadable file", async () => {
    activateLibrary("default", "open");
    failReads(settingsPath, 1);
    await readSettings(userDataPath);
    fs.rmSync(settingsPath);
    await readSettings(userDataPath);

    expect(getLibraryNotices()).toEqual([]);
  });

  it.each<["default" | "second", LibraryOpenState]>([
    ["default", "open"],
    ["default", "failed"],
    ["second", "open"],
    ["second", "failed"],
  ])("of the default library is kept as a copy before a save, while %s is %s", async (id, openState) => {
    activateLibrary(id, openState);
    fs.writeFileSync(settingsPath, DAMAGED);

    await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B, hideAdvancedSettings: false }));
    await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B, hideAdvancedSettings: false }));

    expect(readCopies()).toEqual([DAMAGED]);
    expect(readSharedFile().hideAdvancedSettings).toBe(false);
  });

  it("makes no copy of a file that is good, missing or locked", async () => {
    activateLibrary("default", "open");
    await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_A }));
    fs.rmSync(settingsPath);
    await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_A }));
    failReads(settingsPath, 5);
    await writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_A }));

    expect(readCopies()).toEqual([]);
    expect(readSharedFile().libraryRoots).toEqual(ROOTS_A);
  });

  it.each(["default", "second"] as const)("of the default library stays when no copy can be made in %s", async (id) => {
    activateLibrary(id, "open");
    fs.writeFileSync(settingsPath, DAMAGED);
    failCopies();

    const save = writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B }));

    await expect(save).rejects.toMatchObject({ code: "ENOSPC" });
    expect(fs.readFileSync(settingsPath, "utf-8")).toBe(DAMAGED);
    expect(listTempFiles()).toEqual([]);
  });
});

it("keeps the stored roots when the list of libraries cannot be resolved", async () => {
  fs.writeFileSync(path.join(userDataPath, "libraries.json"), "{ damaged");
  resolveActiveLibrary(userDataPath);

  const settings = await readSettings(userDataPath);
  expect(settings.libraryRoots).toEqual([]);
  await writeSettings(userDataPath, settings);

  expect(readSharedFile().libraryRoots).toEqual(ROOTS_A);
});
