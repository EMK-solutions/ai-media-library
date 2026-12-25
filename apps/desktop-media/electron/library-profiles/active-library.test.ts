import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryProfile } from "../../src/shared/library-profiles";
import {
  __resetActiveLibraryForTesting,
  getActiveLibrary,
  getActiveLibraryDataDir,
  getActiveLibraryOpenState,
  resolveActiveLibrary,
  setActiveLibraryOpenState,
} from "./active-library";
import { createInitialRegistry, serializeLibraryRegistry } from "./registry-format";

const NOW = "2026-12-25T10:00:00.000Z";
const DAMAGED = "{ damaged";

let userDataPath: string;
let listPath: string;

beforeEach(() => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-active-library-test-"));
  listPath = path.join(userDataPath, "libraries.json");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  __resetActiveLibraryForTesting();
  vi.restoreAllMocks();
  fs.rmSync(userDataPath, { recursive: true, force: true });
});

function listWithActive(activeLibraryId: string, changes: Partial<LibraryProfile> = {}): string {
  const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: true });
  const second = {
    id: "second",
    name: "Documents",
    dataDir: "libraries/second",
    createdAt: NOW,
    initializedAt: null,
    removedAt: null,
    ...changes,
  };
  return serializeLibraryRegistry({
    ...initial,
    activeLibraryId,
    libraries: [...initial.libraries, second],
  });
}

describe("active library", () => {
  it("means the default library before it is resolved", () => {
    expect(getActiveLibrary()).toBeNull();
    expect(getActiveLibraryDataDir(userDataPath)).toBe(userDataPath);
  });

  it("uses an in-memory default library when there is no list, and writes nothing", () => {
    const state = resolveActiveLibrary(userDataPath);

    expect(state).toMatchObject({
      status: "resolved",
      userDataPath,
      dataDir: userDataPath,
      listed: false,
      source: "none",
      profile: { id: "default", name: "My library", dataDir: ".", initializedAt: null, removedAt: null },
    });
    expect(getActiveLibrary()).toBe(state);
    expect(getActiveLibraryDataDir(userDataPath)).toBe(userDataPath);
    expect(fs.readdirSync(userDataPath)).toEqual([]);
  });

  it("uses the folder of the active library in the list, without creating it", () => {
    fs.writeFileSync(listPath, listWithActive("second"));
    const dataDir = path.join(userDataPath, "libraries", "second");

    expect(resolveActiveLibrary(userDataPath)).toMatchObject({
      status: "resolved",
      dataDir,
      listed: true,
      source: "primary",
      profile: { id: "second", name: "Documents" },
    });
    expect(getActiveLibraryDataDir(userDataPath)).toBe(dataDir);
    expect(fs.readdirSync(userDataPath)).toEqual(["libraries.json"]);
  });

  it("keeps the failure of a damaged list without a backup", () => {
    fs.writeFileSync(listPath, DAMAGED);

    const state = resolveActiveLibrary(userDataPath);

    const message = `The list of libraries is damaged and has no usable backup: ${listPath}. Nothing was changed.`;
    expect(state).toEqual({ status: "failed", userDataPath, reason: "damaged", message });
    expect(getActiveLibrary()).toBe(state);
    expect(() => getActiveLibraryDataDir(userDataPath)).toThrow(message);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining(message));
  });

  it("turns an unexpected error into a failure", () => {
    vi.spyOn(fs, "readFileSync").mockImplementation(() => {
      throw null;
    });

    expect(resolveActiveLibrary(userDataPath)).toMatchObject({ status: "failed", reason: "unreadable" });
  });

  it("uses the backup's active library when the list is damaged", () => {
    fs.writeFileSync(listPath, DAMAGED);
    fs.writeFileSync(`${listPath}.bak`, listWithActive("second"));

    expect(resolveActiveLibrary(userDataPath)).toMatchObject({
      status: "resolved",
      listed: true,
      source: "backup",
      profile: { id: "second" },
    });
  });

  it("keeps a success, even when the list changes", () => {
    fs.writeFileSync(listPath, listWithActive("second"));
    const first = resolveActiveLibrary(userDataPath);
    fs.writeFileSync(listPath, listWithActive("default"));

    expect(resolveActiveLibrary(userDataPath)).toBe(first);
  });

  it("warns about library folders when both list files are gone", () => {
    const dataDir = path.join(userDataPath, "libraries", "second");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, "desktop-media.db"), "x");

    expect(resolveActiveLibrary(userDataPath)).toMatchObject({ status: "resolved", source: "none" });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("second"));
    expect(fs.readdirSync(userDataPath)).toEqual(["libraries"]);
  });

  it.each<[string, Partial<LibraryProfile>]>([
    ["listed", {}],
    ["removed", { removedAt: NOW }],
  ])("fails when a %s library uses the folder of another one", (_name, changes) => {
    fs.writeFileSync(listPath, listWithActive("default", { dataDir: `${userDataPath}/`, ...changes }));

    expect(resolveActiveLibrary(userDataPath)).toEqual({
      status: "failed",
      userDataPath,
      reason: "damaged",
      message: `The libraries "My library" and "Documents" use the same folder: ${userDataPath}/. Nothing was changed.`,
    });
  });

  it("fails when the folder of the active library belongs to another OS", () => {
    const dataDir = process.platform === "win32" ? "/mnt/libraries/second" : "D:\\Libraries\\second";
    fs.writeFileSync(listPath, listWithActive("second", { dataDir }));

    expect(resolveActiveLibrary(userDataPath)).toEqual({
      status: "failed",
      userDataPath,
      reason: "damaged",
      message: `The folder of the library "Documents" cannot be used on this computer: ${dataDir}. Nothing was changed.`,
    });
  });

  it("ignores such a folder while its library is not active", () => {
    const dataDir = process.platform === "win32" ? "/mnt/libraries/second" : "D:\\Libraries\\second";
    fs.writeFileSync(listPath, listWithActive("default", { dataDir }));

    expect(resolveActiveLibrary(userDataPath).status).toBe("resolved");
  });

  it("tries again after a failure", () => {
    fs.writeFileSync(listPath, DAMAGED);
    expect(resolveActiveLibrary(userDataPath).status).toBe("failed");
    fs.writeFileSync(listPath, listWithActive("second"));

    expect(resolveActiveLibrary(userDataPath)).toMatchObject({
      status: "resolved",
      profile: { id: "second" },
    });
  });

  it("starts with the open state pending and returns what was set", () => {
    expect(getActiveLibraryOpenState()).toBe("pending");
    setActiveLibraryOpenState("open");
    expect(getActiveLibraryOpenState()).toBe("open");
    setActiveLibraryOpenState("failed");
    expect(getActiveLibraryOpenState()).toBe("failed");
  });
});
