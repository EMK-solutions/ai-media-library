import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_SETTINGS } from "../../src/shared/ipc";
import type { RunningWorkItem, SwitchLibraryResult } from "../../src/shared/library-profile-ipc";
import type { LibraryProfile } from "../../src/shared/library-profiles";
import { writeFileAtomic } from "../lib/atomic-file";
import { beginUserFileWrite } from "../lib/user-file-writes";
import { writeSettings } from "../storage";
import {
  __resetActiveLibraryForTesting,
  resolveActiveLibrary,
  setActiveLibraryOpenState,
} from "./active-library";
import { createInitialRegistry, parseLibraryRegistry, serializeLibraryRegistry } from "./registry-format";
import {
  __resetSwitchLibraryForTesting,
  reopenLibrary,
  switchLibrary,
  type SwitchLibraryDeps,
} from "./switch-library";

vi.mock("../lib/atomic-file", async (importOriginal) => {
  const original = await importOriginal<typeof import("../lib/atomic-file")>();
  return { ...original, writeFileAtomic: vi.fn(original.writeFileAtomic) };
});

const NOW = "2026-12-25T10:00:00.000Z";
const FOREIGN_FOLDER = process.platform === "win32" ? "/mnt/photos" : "D:\\photos";
const WORK: RunningWorkItem = { id: "1", kind: "job", label: "Analyze photos", state: "running" };
const RESTARTING = { ok: false, reason: "restarting", message: "The app is already restarting." };
const FILES_BUSY = {
  ok: false,
  reason: "files-busy",
  message: "A photo or video file is still being written. Try again in a moment.",
};

let userDataPath: string;
let listPath: string;

const deps = {
  listRunningWork: vi.fn<SwitchLibraryDeps["listRunningWork"]>(),
  stopRunningWork: vi.fn<SwitchLibraryDeps["stopRunningWork"]>(),
  restartApp: vi.fn<SwitchLibraryDeps["restartApp"]>(),
};

beforeEach(() => {
  userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-switch-library-test-"));
  listPath = path.join(userDataPath, "libraries.json");
  deps.listRunningWork.mockReset().mockReturnValue([]);
  deps.stopRunningWork.mockReset().mockResolvedValue(true);
  deps.restartApp.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  __resetSwitchLibraryForTesting();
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
  const initial = createInitialRegistry({ now: NOW, defaultDatabaseExists: false });
  return serializeLibraryRegistry({
    ...initial,
    activeLibraryId,
    libraries: [...initial.libraries, ...others],
  });
}

/** Writes the list and opens its active library, as a start of the app does. */
function openWith(others: LibraryProfile[], activeLibraryId?: string): void {
  fs.writeFileSync(listPath, listText(others, activeLibraryId));
  resolveActiveLibrary(userDataPath);
  setActiveLibraryOpenState("open");
}

function nextLibraryId(): string {
  const parsed = parseLibraryRegistry(fs.readFileSync(listPath, "utf-8"));
  if (parsed.status !== "ok") throw new Error(`The stored list is ${parsed.status}`);
  return parsed.registry.activeLibraryId;
}

function switchTo(libraryId: string, stopRunningWork = false): Promise<SwitchLibraryResult> {
  return switchLibrary(userDataPath, libraryId, { stopRunningWork }, deps);
}

function areFileWritesAllowed(): boolean {
  const endWrite = beginUserFileWrite();
  endWrite?.();
  return endWrite !== null;
}

async function expectRefused(libraryId: string, failure: object): Promise<void> {
  const before = fs.readFileSync(listPath, "utf-8");
  expect(await switchTo(libraryId)).toEqual({ ok: false, ...failure });
  expect(fs.readFileSync(listPath, "utf-8")).toBe(before);
  expect(deps.stopRunningWork).not.toHaveBeenCalled();
  expect(deps.restartApp).not.toHaveBeenCalled();
}

describe("a good switch", () => {
  it("saves the new library, and only then restarts once", async () => {
    openWith([library("second")]);
    let savedBeforeRestart = "";
    deps.restartApp.mockImplementation(async () => {
      savedBeforeRestart = nextLibraryId();
    });

    expect(await switchTo("second")).toEqual({ ok: true });

    expect(savedBeforeRestart).toBe("second");
    expect(deps.restartApp).toHaveBeenCalledOnce();
    expect(areFileWritesAllowed()).toBe(false);
    expect(await switchTo("second")).toEqual(RESTARTING);
  });

  it("goes back to the default library", async () => {
    openWith([library("second")], "second");
    expect(await switchTo("default")).toEqual({ ok: true });
    expect(nextLibraryId()).toBe("default");
  });

  it("opens a library that has a database", async () => {
    openWith([library("second", { initializedAt: NOW })]);
    const folder = path.join(userDataPath, "libraries", "second");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "desktop-media.db"), "data");
    expect(await switchTo("second")).toEqual({ ok: true });
  });

  it("keeps saving folders in the old library", async () => {
    openWith([library("second"), library("third")], "second");
    expect(await switchTo("third")).toEqual({ ok: true });

    await writeSettings(userDataPath, { ...DEFAULT_APP_SETTINGS, clientId: "test", libraryRoots: ["/photos/late"] });

    const oldFile = path.join(userDataPath, "libraries", "second", "library-settings.json");
    expect(JSON.parse(fs.readFileSync(oldFile, "utf-8"))).toMatchObject({ libraryRoots: ["/photos/late"] });
    expect(fs.existsSync(path.join(userDataPath, "libraries", "third"))).toBe(false);
  });
});

describe("a refused switch", () => {
  const unknown = { reason: "unknown-library", message: "This library is no longer in the list." };

  it("needs a listed library that is not removed", async () => {
    openWith([library("gone", { removedAt: NOW })]);
    await expectRefused("nobody", unknown);
    await expectRefused("gone", unknown);
  });

  it("refuses the open library, also when another one opens next", async () => {
    openWith([library("second")], "second");
    fs.writeFileSync(listPath, listText([library("second")], "default"));
    await expectRefused("second", { reason: "already-open", message: "This library is already open." });
  });

  it("refuses a missing or empty database file", async () => {
    openWith([library("second", { initializedAt: NOW })]);
    const dbPath = path.join(userDataPath, "libraries", "second", "desktop-media.db");
    const failure = {
      reason: "cannot-open",
      message: `The database file of this library is missing or empty: ${dbPath}.`,
    };
    await expectRefused("second", failure);
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.writeFileSync(dbPath, "");
    await expectRefused("second", failure);
  });

  it("refuses a database file that cannot be checked", async () => {
    openWith([library("second", { initializedAt: NOW })]);
    const dbPath = path.join(userDataPath, "libraries", "second", "desktop-media.db");
    vi.spyOn(fs, "statSync").mockImplementation(() => {
      throw Object.assign(new Error("no access"), { code: "EACCES" });
    });
    await expectRefused("second", {
      reason: "cannot-open",
      message: `The database file of this library could not be checked: ${dbPath} (EACCES).`,
    });
  });

  it("refuses a folder that this computer cannot use", async () => {
    openWith([library("second", { dataDir: FOREIGN_FOLDER })]);
    await expectRefused("second", {
      reason: "cannot-open",
      message: `The folder of the library "second" cannot be used on this computer: ${FOREIGN_FOLDER}. Nothing was changed.`,
    });
  });

  it("checks the target again when it saves", async () => {
    openWith([library("second")]);
    const removed = listText([library("second", { removedAt: NOW })]);
    deps.stopRunningWork.mockImplementation(async () => {
      fs.writeFileSync(listPath, removed);
      return true;
    });

    expect(await switchTo("second")).toEqual({ ok: false, ...unknown });
    expect(fs.readFileSync(listPath, "utf-8")).toBe(removed);
    expect(deps.restartApp).not.toHaveBeenCalled();
  });
});

describe("running work", () => {
  it("is returned without the option, and nothing is stopped", async () => {
    openWith([library("second")]);
    deps.listRunningWork.mockReturnValue([WORK]);
    await expectRefused("second", {
      reason: "running-work",
      message: "Switching stops the work that is running.",
      runningWork: [WORK],
    });
    expect(areFileWritesAllowed()).toBe(true);
  });

  it("is stopped with the option, before the list is saved", async () => {
    openWith([library("second")]);
    deps.listRunningWork.mockReturnValue([WORK]);
    let nextWhileStopping = "";
    deps.stopRunningWork.mockImplementation(async () => {
      nextWhileStopping = nextLibraryId();
      return true;
    });

    expect(await switchTo("second", true)).toEqual({ ok: true });
    expect(nextWhileStopping).toBe("default");
    expect(nextLibraryId()).toBe("second");
  });

  it("is stopped before file writes are awaited", async () => {
    openWith([library("second")]);
    vi.useFakeTimers();
    const endWrite = beginUserFileWrite();
    deps.stopRunningWork.mockImplementation(async () => {
      endWrite?.();
      return true;
    });

    const result = switchTo("second", true);
    await vi.advanceTimersByTimeAsync(90_000);

    expect(await result).toEqual({ ok: true });
  });

  it("does not hold up the switch when it does not stop in 10 s", async () => {
    openWith([library("second")]);
    deps.listRunningWork.mockReturnValue([WORK]);
    deps.stopRunningWork.mockResolvedValue(false);

    expect(await switchTo("second", true)).toEqual({ ok: true });
    expect(deps.stopRunningWork.mock.calls).toEqual([[10_000]]);
  });

  it("is also stopped when none is listed, because automatic scans are not listed", async () => {
    openWith([library("second")]);
    await switchTo("second");
    expect(deps.stopRunningWork).toHaveBeenCalledOnce();
  });

  it("gives a failure instead of an error when it cannot be listed", async () => {
    openWith([library("second")]);
    deps.listRunningWork.mockImplementationOnce(() => {
      throw new Error("broken");
    });
    expect(await switchTo("second")).toMatchObject({ ok: false });
    expect(await switchTo("second")).toEqual({ ok: true });
  });
});

describe("writes into photo files", () => {
  it("waits for a write that ends late", async () => {
    openWith([library("second")]);
    const endWrite = beginUserFileWrite();
    const result = switchTo("second");
    await vi.waitFor(() => expect(areFileWritesAllowed()).toBe(false));
    expect(nextLibraryId()).toBe("default");
    expect(deps.restartApp).not.toHaveBeenCalled();

    endWrite?.();

    expect(await result).toEqual({ ok: true });
    expect(nextLibraryId()).toBe("second");
  });

  it("gives up after 90 s, after which writes and a new switch are possible", async () => {
    openWith([library("second")]);
    vi.useFakeTimers();
    const endWrite = beginUserFileWrite();
    const result = switchTo("second");
    await vi.advanceTimersByTimeAsync(90_000);

    expect(await result).toEqual(FILES_BUSY);
    expect(nextLibraryId()).toBe("default");
    expect(deps.restartApp).not.toHaveBeenCalled();

    vi.useRealTimers();
    expect(areFileWritesAllowed()).toBe(true);
    endWrite?.();
    expect(await switchTo("second")).toEqual({ ok: true });
  });
});

describe("problems while switching", () => {
  it("allows writes and a second try when the save fails", async () => {
    openWith([library("second")]);
    vi.mocked(writeFileAtomic).mockRejectedValueOnce(new Error("disk full"));

    expect(await switchTo("second")).toEqual({
      ok: false,
      reason: "save-failed",
      message: "The change could not be saved: disk full",
    });
    expect(nextLibraryId()).toBe("default");
    expect(deps.restartApp).not.toHaveBeenCalled();
    expect(areFileWritesAllowed()).toBe(true);
    expect(await switchTo("second")).toEqual({ ok: true });
  });

  it("refuses a second call during the first", async () => {
    openWith([library("second"), library("third")]);
    const first = switchTo("second");
    expect(await switchTo("third")).toEqual(RESTARTING);
    expect(reopenLibrary(deps)).toEqual(RESTARTING);
    expect(await first).toEqual({ ok: true });
    expect(nextLibraryId()).toBe("second");
    expect(deps.restartApp).toHaveBeenCalledOnce();
  });

  it("leaves a library that failed to open", async () => {
    openWith([library("second")], "second");
    setActiveLibraryOpenState("failed");
    expect(await switchTo("default")).toEqual({ ok: true });
    expect(nextLibraryId()).toBe("default");
  });

  it("works with a list from the backup", async () => {
    fs.writeFileSync(listPath, "{ damaged");
    fs.writeFileSync(`${listPath}.bak`, listText([library("second")]));
    resolveActiveLibrary(userDataPath);
    expect(await switchTo("second")).toEqual({ ok: true });
    expect(nextLibraryId()).toBe("second");
  });

  it("cannot switch without a readable list, but can reopen", async () => {
    fs.writeFileSync(listPath, "{ damaged");
    resolveActiveLibrary(userDataPath);
    await expectRefused("second", { reason: "list-unavailable", message: expect.any(String) });
    expect(reopenLibrary(deps)).toEqual({ ok: true });
    expect(deps.restartApp).toHaveBeenCalledOnce();
  });
});

describe("reopenLibrary", () => {
  it("restarts once when the library failed to open", () => {
    openWith([]);
    setActiveLibraryOpenState("failed");
    expect(reopenLibrary(deps)).toEqual({ ok: true });
    expect(reopenLibrary(deps)).toEqual(RESTARTING);
    expect(deps.restartApp).toHaveBeenCalledOnce();
  });

  it("refuses a working library", () => {
    openWith([]);
    expect(reopenLibrary(deps)).toEqual({
      ok: false,
      reason: "already-open",
      message: "This library is already open.",
    });
    expect(deps.restartApp).not.toHaveBeenCalled();
  });
});
