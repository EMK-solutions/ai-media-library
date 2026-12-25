import fs from "node:fs";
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
import {
  createInitialRegistry,
  serializeLibraryRegistry,
} from "./library-profiles/registry-format";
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
  resolveActiveLibrary(userDataPath);
  setActiveLibraryOpenState(openState);
}

function readSharedFile(): Partial<AppSettings> {
  return JSON.parse(fs.readFileSync(settingsPath, "utf-8")) as Partial<AppSettings>;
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
      makeSettings({ libraryRoots: ROOTS_B, sidebarCollapsed: true }),
    );

    expect(readSharedFile()).toMatchObject({ libraryRoots: ROOTS_A, sidebarCollapsed: true });
    expect(await readSettings(userDataPath)).toMatchObject({
      libraryRoots: ROOTS_B,
      sidebarCollapsed: true,
    });

    activateLibrary("default", "open");
    expect(await readSettings(userDataPath)).toMatchObject({
      libraryRoots: ROOTS_A,
      sidebarCollapsed: true,
    });
  });

  it.each<LibraryOpenState>(["pending", "failed"])(
    "changes no roots while its database is %s",
    async (openState) => {
      activateLibrary("second", openState);

      await writeSettings(userDataPath, makeSettings({ libraryRoots: [], sidebarCollapsed: true }));

      expect(readSharedFile()).toMatchObject({ libraryRoots: ROOTS_A, sidebarCollapsed: true });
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
    fs.rmSync(settingsPath);
    fs.mkdirSync(settingsPath);

    await expect(
      writeSettings(userDataPath, makeSettings({ libraryRoots: ROOTS_B })),
    ).rejects.toMatchObject({ code: "EISDIR" });

    expect(fs.statSync(settingsPath).isDirectory()).toBe(true);
    expect(listTempFiles()).toEqual([]);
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

    await writeSettings(userDataPath, makeSettings({ libraryRoots: [], sidebarCollapsed: true }));

    expect(readSharedFile()).toMatchObject({ libraryRoots: ROOTS_A, sidebarCollapsed: true });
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
