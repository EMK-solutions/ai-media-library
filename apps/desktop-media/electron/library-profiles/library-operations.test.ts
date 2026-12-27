import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryProfileFailure, LibraryProfileResult } from "../../src/shared/library-profile-ipc";
import type { LibraryProfile } from "../../src/shared/library-profiles";
import { writeFileAtomic } from "../lib/atomic-file";
import {
  __resetActiveLibraryForTesting,
  markActiveLibraryRootsDamaged,
  protectActiveLibraryRoots,
  resolveActiveLibrary,
  setActiveLibraryOpenState,
} from "./active-library";
import { getLibraryNotices } from "./library-notices";
import { __resetSharedSettingsForTesting, markSharedSettingsDamaged } from "./shared-settings";
import {
  createLibrary,
  getOpenLibraryId,
  listLibraries,
  removeLibrary,
  renameLibrary,
  restoreLibrary,
} from "./library-operations";
import {
  createInitialRegistry,
  parseLibraryRegistry,
  serializeLibraryRegistry,
  type LibraryRegistry,
} from "./registry-format";

vi.mock("../lib/atomic-file", async (importOriginal) => {
  const original = await importOriginal<typeof import("../lib/atomic-file")>();
  return { ...original, writeFileAtomic: vi.fn(original.writeFileAtomic) };
});

const NOW = "2026-12-25T10:00:00.000Z";
const DAMAGED = "{ damaged";
const UNKNOWN: LibraryProfileFailure = {
  ok: false,
  reason: "unknown-library",
  message: "This library is no longer in the list.",
};
const LIMIT: LibraryProfileFailure = {
  ok: false,
  reason: "limit-reached",
  message: "You can have at most 10 libraries. Remove one first.",
};
const DUPLICATE: LibraryProfileFailure = {
  ok: false,
  reason: "invalid-name",
  message: "Another library already has this name.",
  nameProblem: "duplicate",
};

let userDataPath: string;
let listPath: string;
let backupPath: string;

beforeEach(() => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-library-operations-test-"));
  listPath = path.join(userDataPath, "libraries.json");
  backupPath = `${listPath}.bak`;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  __resetActiveLibraryForTesting();
  vi.restoreAllMocks();
  fs.rmSync(userDataPath, { recursive: true, force: true });
});

function library(id: string, changes: Partial<LibraryProfile> = {}): LibraryProfile {
  return {
    id,
    name: id,
    dataDir: `libraries/${id}`,
    createdAt: NOW,
    initializedAt: null,
    removedAt: null,
    ...changes,
  };
}

function listText(others: LibraryProfile[], activeLibraryId = "default"): string {
  const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: true });
  return serializeLibraryRegistry({
    ...initial,
    activeLibraryId,
    libraries: [...initial.libraries, ...others],
  });
}

function writeList(others: LibraryProfile[], activeLibraryId?: string): void {
  fs.writeFileSync(listPath, listText(others, activeLibraryId));
}

function storedList(): LibraryRegistry {
  const parsed = parseLibraryRegistry(fs.readFileSync(listPath, "utf-8"));
  if (parsed.status !== "ok") throw new Error(`The stored list is ${parsed.status}`);
  return parsed.registry;
}

function storedLibrary(id: string): LibraryProfile | undefined {
  return storedList().libraries.find((entry) => entry.id === id);
}

/** Libraries besides the default one. */
function manyLibraries(count: number): LibraryProfile[] {
  return Array.from({ length: count }, (_, index) => library(`lib-${index + 1}`));
}

function writeFileIn(folder: string, name: string, text: string): string {
  const filePath = path.join(userDataPath, folder, name);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
  return filePath;
}

async function expectRefused(
  operation: () => Promise<LibraryProfileResult>,
  failure: LibraryProfileFailure,
): Promise<void> {
  const before = fs.readFileSync(listPath, "utf-8");
  expect(await operation()).toEqual(failure);
  expect(fs.readFileSync(listPath, "utf-8")).toBe(before);
}

describe("listLibraries without a list", () => {
  it("shows the default library as open and writes nothing", () => {
    expect(listLibraries(userDataPath)).toEqual({
      ok: true,
      canAddLibrary: true,
      libraries: [
        {
          id: "default",
          name: "My library",
          folderPath: userDataPath,
          createdAt: expect.any(String),
          removedAt: null,
          isDefault: true,
          isOpen: true,
        },
      ],
    });
    expect(fs.readdirSync(userDataPath)).toEqual([]);
  });

  it("also shows a library folder found on disk", () => {
    writeFileIn("libraries/second", "desktop-media.db", "data");

    expect(listLibraries(userDataPath)).toMatchObject({
      ok: true,
      libraries: [
        { id: "default" },
        {
          id: "second",
          name: "Recovered library",
          folderPath: path.join(userDataPath, "libraries", "second"),
          isDefault: false,
          isOpen: false,
        },
      ],
    });
    expect(fs.readdirSync(userDataPath)).toEqual(["libraries"]);
  });

  it("turns an unexpected error into a failure", () => {
    vi.spyOn(fs, "readdirSync").mockImplementation(() => {
      throw new Error("no access");
    });
    expect(listLibraries(userDataPath)).toEqual({
      ok: false,
      reason: "list-unavailable",
      message: "no access",
    });
  });
});

describe("listLibraries with a list", () => {
  it("includes removed libraries in list order and reports the limit", () => {
    writeList([library("gone", { removedAt: NOW }), ...manyLibraries(9)]);

    const result = listLibraries(userDataPath);

    expect(result).toMatchObject({ ok: true, canAddLibrary: false });
    const ids = result.ok ? result.libraries.map((entry) => entry.id) : [];
    expect(ids.slice(0, 3)).toEqual(["default", "gone", "lib-1"]);
  });

  it("marks the library of this run as open, whatever opens next", () => {
    writeList([library("second")], "second");
    resolveActiveLibrary(userDataPath);
    writeList([library("second")], "default");

    expect(getOpenLibraryId()).toBe("second");
    expect(listLibraries(userDataPath)).toMatchObject({
      libraries: [{ id: "default", isOpen: false }, { id: "second", isOpen: true }],
    });
  });
});

describe("getLibraryNotices", () => {
  function resolveFromBackup(): void {
    fs.writeFileSync(listPath, DAMAGED);
    fs.writeFileSync(backupPath, listText([library("second")], "second"));
    resolveActiveLibrary(userDataPath);
  }

  it("has none for a library that opened normally", () => {
    expect(getLibraryNotices()).toEqual([]);
    writeList([library("second")], "second");
    resolveActiveLibrary(userDataPath);
    expect(getLibraryNotices()).toEqual([]);
  });

  it("tells that the list came from its backup", () => {
    resolveFromBackup();
    expect(getLibraryNotices()).toEqual(["list-from-backup"]);
  });

  it("tells that the folders are not saved", () => {
    writeList([library("second")], "second");
    resolveActiveLibrary(userDataPath);
    protectActiveLibraryRoots();
    expect(getLibraryNotices()).toEqual(["folders-not-saved"]);
  });

  it("tells that the settings were damaged", () => {
    markSharedSettingsDamaged();
    expect(getLibraryNotices()).toEqual(["settings-damaged"]);
    __resetSharedSettingsForTesting();
  });

  it("tells that the folder list was damaged", () => {
    resolveActiveLibrary(userDataPath);
    markActiveLibraryRootsDamaged();
    expect(getLibraryNotices()).toEqual(["folders-damaged"]);
  });

  it("tells all", () => {
    resolveFromBackup();
    markActiveLibraryRootsDamaged();
    protectActiveLibraryRoots();
    expect(getLibraryNotices()).toEqual(["list-from-backup", "folders-damaged", "folders-not-saved"]);
  });

  it("has none when the library could not be determined", () => {
    fs.writeFileSync(listPath, DAMAGED);
    fs.writeFileSync(backupPath, DAMAGED);
    resolveActiveLibrary(userDataPath);
    expect(getLibraryNotices()).toEqual([]);
  });
});

describe("createLibrary", () => {
  it("adds an entry with a normalized name and creates no folder", async () => {
    writeFileIn("", "desktop-media.db", "data");

    const result = await createLibrary(userDataPath, "  My   documents ");

    if (!result.ok) throw new Error(result.message);
    const { id } = result.library;
    expect(result.library).toMatchObject({
      name: "My documents",
      folderPath: path.join(userDataPath, "libraries", id),
      isDefault: false,
      isOpen: false,
      removedAt: null,
    });
    expect(storedList().activeLibraryId).toBe("default");
    expect(storedLibrary(id)).toMatchObject({ dataDir: `libraries/${id}`, initializedAt: null });
    expect(storedLibrary("default")?.initializedAt).toEqual(expect.any(String));
    expect(fs.existsSync(path.join(userDataPath, "libraries"))).toBe(false);
  });

  it.each([
    ["  ", "empty", "Enter a name."],
    ["x".repeat(61), "too-long", "Use at most 60 characters."],
    ["my LIBRARY", "duplicate", "Another library already has this name."],
  ] as const)("refuses the name %j", async (name, nameProblem, message) => {
    writeList([]);
    await expectRefused(() => createLibrary(userDataPath, name), {
      ok: false,
      reason: "invalid-name",
      message,
      nameProblem,
    });
  });

  it("refuses the 11th library", async () => {
    writeList(manyLibraries(9));
    await expectRefused(() => createLibrary(userDataPath, "One more"), LIMIT);
  });

  it("allows only one of two creates started together at 9 libraries", async () => {
    writeList(manyLibraries(8));

    const results = await Promise.all([
      createLibrary(userDataPath, "First"),
      createLibrary(userDataPath, "Second"),
    ]);

    expect(results).toEqual([expect.objectContaining({ ok: true }), LIMIT]);
    expect(storedList().libraries).toHaveLength(10);
  });
});

describe("renameLibrary", () => {
  beforeEach(() => {
    writeList([library("second"), library("third"), library("gone", { removedAt: NOW })], "second");
    resolveActiveLibrary(userDataPath);
  });

  it.each(["default", "second", "third"])("renames %s", async (id) => {
    expect(await renameLibrary(userDataPath, id, " New  name ")).toMatchObject({
      ok: true,
      library: { id, name: "New name", isOpen: id === "second" },
    });
    expect(storedLibrary(id)?.name).toBe("New name");
  });

  it("allows other letter case for its own name, but not the name of another library", async () => {
    expect(await renameLibrary(userDataPath, "third", "THIRD")).toMatchObject({ ok: true });
    expect(storedLibrary("third")?.name).toBe("THIRD");
    await expectRefused(() => renameLibrary(userDataPath, "third", "SECOND"), DUPLICATE);
  });

  it.each(["gone", "nobody"])("refuses the library %s", async (id) => {
    await expectRefused(() => renameLibrary(userDataPath, id, "New name"), UNKNOWN);
  });
});

describe("removeLibrary", () => {
  it("refuses the default library", async () => {
    writeList([library("second")], "second");
    resolveActiveLibrary(userDataPath);
    await expectRefused(() => removeLibrary(userDataPath, "default"), {
      ok: false,
      reason: "default-library",
      message: "The default library cannot be removed.",
    });
  });

  it("refuses the open library, also when another one opens next", async () => {
    writeList([library("second")], "second");
    resolveActiveLibrary(userDataPath);
    writeList([library("second")], "default");
    await expectRefused(() => removeLibrary(userDataPath, "second"), {
      ok: false,
      reason: "library-in-use",
      message: "This library is open. Open another library first.",
    });
  });

  it("refuses the library that another app instance has switched to", async () => {
    writeList([library("second")]);
    resolveActiveLibrary(userDataPath);
    writeList([library("second")], "second");
    await expectRefused(() => removeLibrary(userDataPath, "second"), {
      ok: false,
      reason: "library-in-use",
      message: "This library opens at the next start. Open another library first.",
    });
  });

  it("refuses an unknown library", async () => {
    writeList([]);
    await expectRefused(() => removeLibrary(userDataPath, "nobody"), UNKNOWN);
  });

  it("hides the library, keeps its files, and does nothing the second time", async () => {
    writeList([library("second", { initializedAt: NOW })]);
    const files = [
      writeFileIn("libraries/second", "desktop-media.db", "database"),
      writeFileIn("libraries/second", "library-settings.json", "folders"),
      writeFileIn("libraries/second/face-crops", "1.jpg", "crop"),
    ];

    const result = await removeLibrary(userDataPath, "second");

    expect(result).toMatchObject({ ok: true, library: { id: "second", removedAt: expect.any(String) } });
    expect(storedLibrary("second")).toMatchObject({ initializedAt: NOW, removedAt: expect.any(String) });
    expect(files.map((file) => fs.readFileSync(file, "utf-8"))).toEqual(["database", "folders", "crop"]);
    const before = fs.readFileSync(listPath, "utf-8");
    expect(await removeLibrary(userDataPath, "second")).toEqual(result);
    expect(fs.readFileSync(listPath, "utf-8")).toBe(before);
  });
});

describe("restoreLibrary", () => {
  it("shows the library again under its old name", async () => {
    writeList([library("gone", { removedAt: NOW, initializedAt: NOW })]);
    expect(await restoreLibrary(userDataPath, "gone")).toMatchObject({
      ok: true,
      library: { id: "gone", name: "gone", removedAt: null },
    });
    expect(storedLibrary("gone")).toEqual(library("gone", { initializedAt: NOW }));
  });

  it("refuses at the limit", async () => {
    writeList([...manyLibraries(9), library("gone", { removedAt: NOW })]);
    await expectRefused(() => restoreLibrary(userDataPath, "gone"), LIMIT);
  });

  it("needs a new name when the old one is taken", async () => {
    writeList([library("second", { name: "Gone" }), library("gone", { removedAt: NOW })]);
    await expectRefused(() => restoreLibrary(userDataPath, "gone"), DUPLICATE);

    expect(await restoreLibrary(userDataPath, "gone", " Old  one ")).toMatchObject({ ok: true });
    expect(storedLibrary("gone")).toMatchObject({ name: "Old one", removedAt: null });
  });

  it("ignores a library that is not removed, and the given name", async () => {
    writeList([library("second")]);
    const before = fs.readFileSync(listPath, "utf-8");
    expect(await restoreLibrary(userDataPath, "second", "Other")).toMatchObject({
      ok: true,
      library: { name: "second" },
    });
    expect(fs.readFileSync(listPath, "utf-8")).toBe(before);
  });

  it("refuses an unknown library", async () => {
    writeList([]);
    await expectRefused(() => restoreLibrary(userDataPath, "nobody"), UNKNOWN);
  });
});

describe("problems with the open library or the list", () => {
  it("works when the open library failed to open", async () => {
    writeList([library("second"), library("third")], "second");
    resolveActiveLibrary(userDataPath);
    setActiveLibraryOpenState("failed");

    expect(await createLibrary(userDataPath, "New")).toMatchObject({ ok: true });
    expect(await renameLibrary(userDataPath, "second", "Broken")).toMatchObject({ ok: true });
    expect(await removeLibrary(userDataPath, "third")).toMatchObject({ ok: true });
    expect(await restoreLibrary(userDataPath, "third")).toMatchObject({ ok: true });
    expect(await removeLibrary(userDataPath, "second")).toMatchObject({ reason: "library-in-use" });
    expect(listLibraries(userDataPath)).toMatchObject({
      ok: true,
      libraries: [{ id: "default" }, { name: "Broken", isOpen: true }, { id: "third" }, { name: "New" }],
    });
  });

  it("repairs a damaged list from the backup when a library is created", async () => {
    fs.writeFileSync(listPath, DAMAGED);
    fs.writeFileSync(backupPath, listText([library("second")]));

    expect(await createLibrary(userDataPath, "New")).toMatchObject({ ok: true });
    expect(storedList().libraries.map((entry) => entry.name)).toEqual(["My library", "second", "New"]);
  });

  it("changes nothing when the list and the backup are damaged", async () => {
    fs.writeFileSync(listPath, DAMAGED);
    fs.writeFileSync(backupPath, `${DAMAGED} too`);
    resolveActiveLibrary(userDataPath);

    const failure: LibraryProfileFailure = {
      ok: false,
      reason: "list-unavailable",
      message: `The list of libraries is damaged and has no usable backup: ${listPath}. Nothing was changed.`,
    };
    expect(getOpenLibraryId()).toBeNull();
    expect(listLibraries(userDataPath)).toEqual(failure);
    expect(await createLibrary(userDataPath, "New")).toEqual(failure);
    expect(await renameLibrary(userDataPath, "second", "New")).toEqual(failure);
    expect(await removeLibrary(userDataPath, "second")).toEqual(failure);
    expect(await restoreLibrary(userDataPath, "second")).toEqual(failure);
    expect(fs.readFileSync(listPath, "utf-8")).toBe(DAMAGED);
    expect(fs.readFileSync(backupPath, "utf-8")).toBe(`${DAMAGED} too`);
  });

  it("reports a failed write and keeps the list", async () => {
    writeList([library("second")]);
    vi.mocked(writeFileAtomic).mockRejectedValueOnce(new Error("disk full"));

    await expectRefused(() => createLibrary(userDataPath, "New"), {
      ok: false,
      reason: "save-failed",
      message: "The change could not be saved: disk full",
    });
    expect(console.error).toHaveBeenCalled();
    expect(await createLibrary(userDataPath, "New")).toMatchObject({ ok: true });
  });
});
