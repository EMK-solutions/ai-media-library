import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetActiveLibraryForTesting, resolveActiveLibrary } from "./active-library";
import { getActiveDatabaseLocation } from "./database-location";
import { createInitialRegistry, serializeLibraryRegistry } from "./registry-format";

const NOW = "2026-12-25T10:00:00.000Z";

let userDataPath: string;

beforeEach(() => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-database-location-test-"));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  __resetActiveLibraryForTesting();
  vi.restoreAllMocks();
  fs.rmSync(userDataPath, { recursive: true, force: true });
});

describe("getActiveDatabaseLocation", () => {
  it("is the app data folder for the default library, resolved or not", () => {
    const expected = {
      databaseFolderPath: userDataPath,
      dbPath: path.join(userDataPath, "desktop-media.db"),
    };
    expect(getActiveDatabaseLocation(userDataPath)).toEqual(expected);

    resolveActiveLibrary(userDataPath);

    expect(getActiveDatabaseLocation(userDataPath)).toEqual(expected);
  });

  it("is the library's own folder for a second library", () => {
    const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: true });
    const second = {
      id: "second",
      name: "Documents",
      dataDir: "libraries/second",
      createdAt: NOW,
      initializedAt: null,
      removedAt: null,
    };
    fs.writeFileSync(
      path.join(userDataPath, "libraries.json"),
      serializeLibraryRegistry({
        ...initial,
        activeLibraryId: "second",
        libraries: [...initial.libraries, second],
      }),
    );
    resolveActiveLibrary(userDataPath);

    const folder = path.join(userDataPath, "libraries", "second");
    expect(getActiveDatabaseLocation(userDataPath)).toEqual({
      databaseFolderPath: folder,
      dbPath: path.join(folder, "desktop-media.db"),
    });
  });

  it("is unknown when the active library could not be resolved", () => {
    fs.writeFileSync(path.join(userDataPath, "libraries.json"), "{ damaged");
    resolveActiveLibrary(userDataPath);

    expect(getActiveDatabaseLocation(userDataPath)).toEqual({
      databaseFolderPath: null,
      dbPath: null,
    });
  });
});
