import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryProfile } from "../../src/shared/library-profiles";
import { DATABASE_FILE_NAME } from "./library-files";
import { markLibraryInitialized, updateLibraryRegistry } from "./registry";
import { createInitialRegistry, serializeLibraryRegistry, type LibraryRegistry } from "./registry-format";
import { LibraryRegistryError, readLibraryRegistry } from "./registry-read";

const NOW = "2026-12-25T10:00:00.000Z";
const LATER = "2026-12-26T10:00:00.000Z";
const DAMAGED = "{ damaged";
const NEWER = '{ "version": 2 }';

let userDataPath: string;
let primaryPath: string;
let backupPath: string;

beforeEach(() => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-library-registry-test-"));
  primaryPath = path.join(userDataPath, "libraries.json");
  backupPath = path.join(userDataPath, "libraries.json.bak");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(userDataPath, { recursive: true, force: true });
});

function addLibrary(registry: LibraryRegistry, id: string): LibraryRegistry {
  const library: LibraryProfile = {
    id,
    name: id,
    dataDir: `libraries/${id}`,
    createdAt: NOW,
    initializedAt: null,
    removedAt: null,
  };
  return { ...registry, libraries: [...registry.libraries, library] };
}

const primaryList = addLibrary(createInitialRegistry({ now: NOW, defaultDatabaseExists: true }), "primary");
const backupList = addLibrary(createInitialRegistry({ now: NOW, defaultDatabaseExists: true }), "backup");
const VALID_PRIMARY = serializeLibraryRegistry(primaryList);
const VALID_BACKUP = serializeLibraryRegistry(backupList);

function writeFiles(primary: string | null, backup: string | null): void {
  if (primary !== null) fs.writeFileSync(primaryPath, primary);
  if (backup !== null) fs.writeFileSync(backupPath, backup);
}

function read(filePath: string): string {
  return fs.readFileSync(filePath, "utf-8");
}

function libraryIds(registry: LibraryRegistry): string[] {
  return registry.libraries.map((library) => library.id);
}

function damagedCopies(): string[] {
  return fs.readdirSync(userDataPath).filter((name) => name.includes(".damaged-"));
}

/** Renames to a path that starts like this fail. All others work. */
function failRenamesTo(pathStart: string): void {
  vi.spyOn(fsPromises, "rename").mockImplementation(async (from, to) => {
    if (String(to).startsWith(pathStart)) throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
    fs.renameSync(from, to);
  });
}

describe("readLibraryRegistry", () => {
  it("is missing without any file", () => {
    expect(readLibraryRegistry(userDataPath)).toEqual({ status: "missing" });
  });

  it.each([VALID_BACKUP, DAMAGED, NEWER, null])("uses a valid list, whatever the backup is", (backup) => {
    writeFiles(VALID_PRIMARY, backup);
    expect(readLibraryRegistry(userDataPath)).toEqual({
      status: "loaded",
      registry: primaryList,
      source: "primary",
    });
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each([DAMAGED, null])("uses a valid backup when the list is damaged or missing (%j)", (primary) => {
    writeFiles(primary, VALID_BACKUP);
    expect(readLibraryRegistry(userDataPath)).toEqual({
      status: "loaded",
      registry: backupList,
      source: "backup",
    });
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it.each([
    [DAMAGED, DAMAGED],
    [DAMAGED, null],
    [null, DAMAGED],
  ])("fails as damaged for list %j and backup %j", (primary, backup) => {
    writeFiles(primary, backup);
    expect(readLibraryRegistry(userDataPath)).toEqual({
      status: "failed",
      reason: "damaged",
      message: `The list of libraries is damaged and has no usable backup: ${primaryPath}. Nothing was changed.`,
    });
  });

  it("fails for a newer version and does not use the backup", () => {
    writeFiles(NEWER, VALID_BACKUP);
    expect(readLibraryRegistry(userDataPath)).toEqual({
      status: "failed",
      reason: "newer-version",
      message: `The list of libraries was written by a newer version of the app: ${primaryPath}. Update the app to open it.`,
    });
  });

  it("fails when the list cannot be read and does not use the backup", () => {
    fs.mkdirSync(primaryPath);
    writeFiles(null, VALID_BACKUP);
    expect(readLibraryRegistry(userDataPath)).toEqual({
      status: "failed",
      reason: "unreadable",
      message: `The list of libraries could not be read: ${primaryPath} (EISDIR).`,
    });
  });

  it("fails when the needed backup has a newer version or cannot be read", () => {
    writeFiles(DAMAGED, NEWER);
    expect(readLibraryRegistry(userDataPath)).toMatchObject({ status: "failed", reason: "newer-version" });
    fs.rmSync(backupPath);
    fs.mkdirSync(backupPath);
    expect(readLibraryRegistry(userDataPath)).toMatchObject({ status: "failed", reason: "unreadable" });
  });
});

describe("updateLibraryRegistry", () => {
  it("throws and keeps both files when both are damaged", async () => {
    writeFiles(DAMAGED, "also damaged");
    const change = vi.fn((registry: LibraryRegistry) => addLibrary(registry, "new"));
    const update = updateLibraryRegistry(userDataPath, change);
    await expect(update).rejects.toBeInstanceOf(LibraryRegistryError);
    await expect(update).rejects.toMatchObject({ reason: "damaged" });
    expect(change).not.toHaveBeenCalled();
    expect(read(primaryPath)).toBe(DAMAGED);
    expect(read(backupPath)).toBe("also damaged");
  });

  it.each([true, false])("creates the list and its backup (database exists: %s)", async (hasDatabase) => {
    if (hasDatabase) fs.writeFileSync(path.join(userDataPath, DATABASE_FILE_NAME), "x");
    const saved = await updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    expect(readLibraryRegistry(userDataPath)).toEqual({ status: "loaded", registry: saved, source: "primary" });
    expect(libraryIds(saved)).toEqual(["default", "new"]);
    expect(saved.libraries[0]?.initializedAt).toEqual(hasDatabase ? expect.any(String) : null);
    expect(read(backupPath)).toBe(read(primaryPath));
  });

  it("keeps the previous text as the backup", async () => {
    // Other formatting than ours, to show that the text is copied and not written again.
    const previous = JSON.stringify(primaryList);
    writeFiles(previous, VALID_BACKUP);
    await updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    expect(read(backupPath)).toBe(previous);
    expect(fs.readdirSync(userDataPath).sort()).toEqual(["libraries.json", "libraries.json.bak"]);
  });

  it("repairs a damaged list from the backup and keeps the backup", async () => {
    writeFiles(DAMAGED, VALID_BACKUP);
    const saved = await updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    expect(libraryIds(saved)).toEqual(["default", "backup", "new"]);
    expect(readLibraryRegistry(userDataPath)).toEqual({ status: "loaded", registry: saved, source: "primary" });
    expect(read(backupPath)).toBe(VALID_BACKUP);
    const kept = damagedCopies();
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatch(/^libraries\.json\.damaged-[\dTZ-]+$/);
    expect(read(path.join(userDataPath, String(kept[0])))).toBe(DAMAGED);
  });

  it("repairs a missing list from the backup without a damaged copy", async () => {
    writeFiles(null, VALID_BACKUP);
    await updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    expect(fs.readdirSync(userDataPath).sort()).toEqual(["libraries.json", "libraries.json.bak"]);
  });

  it("saves the list when only its first backup fails", async () => {

    failRenamesTo(backupPath);
    const saved = await updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    expect(readLibraryRegistry(userDataPath)).toMatchObject({ registry: saved, source: "primary" });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(backupPath), expect.anything());
  });

  it("changes nothing when a damaged list cannot be kept", async () => {
    writeFiles(DAMAGED, VALID_BACKUP);
    failRenamesTo(`${primaryPath}.damaged-`);
    const update = updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    await expect(update).rejects.toMatchObject({ code: "ENOSPC" });
    expect(read(primaryPath)).toBe(DAMAGED);
    expect(read(backupPath)).toBe(VALID_BACKUP);
    expect(fs.readdirSync(userDataPath).sort()).toEqual(["libraries.json", "libraries.json.bak"]);
  });

  it("changes nothing when the previous list cannot be backed up", async () => {
    writeFiles(VALID_PRIMARY, VALID_BACKUP);
    failRenamesTo(backupPath);
    const update = updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    await expect(update).rejects.toMatchObject({ code: "ENOSPC" });
    expect(read(primaryPath)).toBe(VALID_PRIMARY);
    expect(read(backupPath)).toBe(VALID_BACKUP);
    expect(fs.readdirSync(userDataPath).sort()).toEqual(["libraries.json", "libraries.json.bak"]);
  });

  it("creates no list when the library folders cannot be listed", async () => {
    const readdir = vi.spyOn(fs, "readdirSync").mockImplementation(() => {
      throw Object.assign(new Error("EACCES"), { code: "EACCES" });
    });
    const update = updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    await expect(update).rejects.toMatchObject({ code: "EACCES" });
    readdir.mockRestore();
    expect(fs.readdirSync(userDataPath)).toEqual([]);
  });

  it("adds back library folders when both list files are gone", async () => {
    for (const id of ["a1", "b2", "default", "Not-valid", "no-database"]) {
      fs.mkdirSync(path.join(userDataPath, "libraries", id), { recursive: true });
      if (id !== "no-database") {
        fs.writeFileSync(path.join(userDataPath, "libraries", id, DATABASE_FILE_NAME), "x");
      }
    }
    fs.writeFileSync(path.join(userDataPath, "libraries", "file"), "x");

    const saved = await updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));

    expect(libraryIds(saved)).toEqual(["default", "a1", "b2", "new"]);
    expect(saved.libraries.slice(1, 3)).toEqual([
      expect.objectContaining({ name: "Recovered library", dataDir: "libraries/a1", removedAt: null }),
      expect.objectContaining({ name: "Recovered library 2", dataDir: "libraries/b2", removedAt: null }),
    ]);
    expect(saved.libraries[1]?.initializedAt).toEqual(expect.any(String));
    expect(saved.libraries[2]?.initializedAt).toEqual(expect.any(String));
    expect(readLibraryRegistry(userDataPath)).toMatchObject({ registry: saved });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(path.join("libraries", "default")));
  });

  it("writes nothing when the same object is returned", async () => {
    await updateLibraryRegistry(userDataPath, (registry) => registry);
    expect(fs.readdirSync(userDataPath)).toEqual([]);
    writeFiles(VALID_PRIMARY, null);
    await updateLibraryRegistry(userDataPath, (registry) => registry);
    expect(read(primaryPath)).toBe(VALID_PRIMARY);
    expect(fs.existsSync(backupPath)).toBe(false);
  });

  it("writes nothing for an invalid change, and later updates still work", async () => {
    writeFiles(VALID_PRIMARY, null);
    const invalid = updateLibraryRegistry(userDataPath, (registry) => ({ ...registry, activeLibraryId: "x" }));
    await expect(invalid).rejects.toThrow();
    expect(read(primaryPath)).toBe(VALID_PRIMARY);
    expect(fs.existsSync(backupPath)).toBe(false);
    const saved = await updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "new"));
    expect(libraryIds(saved)).toEqual(["default", "primary", "new"]);
  });

  it("keeps both of two updates started together", async () => {
    await Promise.all([
      updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "first")),
      updateLibraryRegistry(userDataPath, (registry) => addLibrary(registry, "second")),
    ]);
    const result = readLibraryRegistry(userDataPath);
    expect(result.status === "loaded" && libraryIds(result.registry)).toEqual(["default", "first", "second"]);
  });
});

describe("markLibraryInitialized", () => {
  it("creates no file without a list", async () => {
    await markLibraryInitialized(userDataPath, "default", NOW);
    expect(fs.readdirSync(userDataPath)).toEqual([]);
  });

  it("sets the value once and changes nothing else", async () => {
    writeFiles(VALID_PRIMARY, null);
    await markLibraryInitialized(userDataPath, "primary", LATER);
    await markLibraryInitialized(userDataPath, "primary", "2027-01-01T00:00:00.000Z");
    const [defaultLibrary, second] = primaryList.libraries;
    expect(readLibraryRegistry(userDataPath)).toMatchObject({
      registry: { ...primaryList, libraries: [defaultLibrary, { ...second, initializedAt: LATER }] },
    });
  });

  it.each([VALID_PRIMARY, DAMAGED])("keeps the value when the app falls back to the backup", async (primary) => {
    writeFiles(primary, VALID_PRIMARY);
    await markLibraryInitialized(userDataPath, "primary", LATER);
    expect(read(backupPath)).toBe(read(primaryPath));

    fs.writeFileSync(primaryPath, DAMAGED);
    const result = readLibraryRegistry(userDataPath);
    expect(result).toMatchObject({ status: "loaded", source: "backup" });
    expect(result.status === "loaded" && result.registry.libraries[1]?.initializedAt).toBe(LATER);
  });

  it.each(["default", "unknown"])("writes nothing for a library that is set or unknown (%s)", async (id) => {
    writeFiles(VALID_PRIMARY, null);
    await markLibraryInitialized(userDataPath, id, LATER);
    expect(read(primaryPath)).toBe(VALID_PRIMARY);
    expect(fs.existsSync(backupPath)).toBe(false);
  });

  it("throws when the list cannot be used", async () => {
    writeFiles(DAMAGED, null);
    await expect(markLibraryInitialized(userDataPath, "default", NOW)).rejects.toBeInstanceOf(LibraryRegistryError);
  });
});
