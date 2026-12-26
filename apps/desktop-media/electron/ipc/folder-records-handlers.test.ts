import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOLDER_RECORDS_IPC_CHANNELS } from "../../src/shared/folder-records-ipc";
import type { RunningWorkItem } from "../../src/shared/library-profile-ipc";
import type { ForgetFolderOptions } from "../db/forget-folder-records";
import {
  __resetActiveLibraryForTesting,
  resolveActiveLibrary,
  setActiveLibraryOpenState,
} from "../library-profiles/active-library";
import { createInitialRegistry, serializeLibraryRegistry } from "../library-profiles/registry-format";

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const electron = vi.hoisted(() => ({ userData: "", handlers: new Map<string, unknown>() }));
const mocks = vi.hoisted(() => ({
  count: vi.fn(() => 7),
  forget: vi.fn(),
  listRunningWork: vi.fn((): RunningWorkItem[] => []),
  stopRunningJobs: vi.fn(async () => true),
}));

vi.mock("electron", () => ({
  app: { getPath: (): string => electron.userData },
  ipcMain: {
    handle: (channel: string, handler: unknown): void => {
      electron.handlers.set(channel, handler);
    },
  },
}));
vi.mock("../db/forget-folder-records", () => ({
  countFolderRecords: mocks.count,
  forgetFolderRecords: mocks.forget,
}));
vi.mock("../db/semantic-search", () => ({ clearVectorCache: vi.fn(), clearDescriptionVectorCache: vi.fn() }));
vi.mock("../db/speech-chunk-search", () => ({ clearSpeechVectorCache: vi.fn() }));
vi.mock("../face-crop", () => ({ deleteFaceCropFiles: vi.fn(async () => undefined) }));
vi.mock("./state", () => ({ analyzedPhotosByFolder: new Map(), detectedFacesByFolder: new Map() }));
vi.mock("../library-profiles/running-work", () => ({
  listRunningWork: mocks.listRunningWork,
  stopRunningJobs: mocks.stopRunningJobs,
}));

import { readSettings, writeSettings } from "../storage";
import { registerFolderRecordsHandlers } from "./folder-records-handlers";

const CHANNELS = FOLDER_RECORDS_IPC_CHANNELS;
const REQUEST = { folderPath: "/photos", keptFolders: ["/other"] };
const sender = { isDestroyed: vi.fn(() => false), send: vi.fn() };

function invoke(channel: string, ...args: unknown[]): Promise<unknown> {
  return Promise.resolve((electron.handlers.get(channel) as Handler)({ sender }, ...args));
}

/** Opens a library. Gives the path of the file with its folder list. */
function openLibrary(id: "default" | "second"): string {
  const now = "2026-12-25T10:00:00.000Z";
  const initial = createInitialRegistry({ now, defaultDatabaseExists: true });
  const second = {
    id: "second",
    name: "Documents",
    dataDir: "libraries/second",
    createdAt: now,
    initializedAt: null,
    removedAt: null,
  };
  fs.writeFileSync(
    path.join(electron.userData, "libraries.json"),
    serializeLibraryRegistry({ ...initial, activeLibraryId: id, libraries: [...initial.libraries, second] }),
  );
  resolveActiveLibrary(electron.userData);
  setActiveLibraryOpenState("open");
  if (id === "default") return path.join(electron.userData, "media-settings.json");
  const dataDir = path.join(electron.userData, "libraries", "second");
  fs.mkdirSync(dataDir, { recursive: true });
  return path.join(dataDir, "library-settings.json");
}

async function expectRefusedAsUnknownList(): Promise<void> {
  expect(await invoke(CHANNELS.count, REQUEST)).toEqual({ ok: true, itemCount: 0 });
  expect(await invoke(CHANNELS.forget, REQUEST, { stopRunningWork: true })).toMatchObject({
    ok: false,
    reason: "roots-not-saved",
  });
  expect(mocks.forget).not.toHaveBeenCalled();
  expect(mocks.stopRunningJobs).not.toHaveBeenCalled();
}

beforeEach(() => {
  electron.userData = fs.mkdtempSync(path.join(os.tmpdir(), "emk-folder-records-test-"));
  electron.handlers.clear();
  vi.clearAllMocks();
  mocks.listRunningWork.mockReturnValue([]);
  mocks.forget.mockResolvedValue({ status: "done", itemCount: 3, deletedFaceIds: new Set() });
  sender.isDestroyed.mockReturnValue(false);
  sender.send.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  registerFolderRecordsHandlers();
});

afterEach(() => {
  __resetActiveLibraryForTesting();
  vi.restoreAllMocks();
  fs.rmSync(electron.userData, { recursive: true, force: true });
});

describe("folder records handlers", () => {
  it("answer with the count and the result, and keep the stored folders", async () => {
    fs.writeFileSync(openLibrary("default"), JSON.stringify({ libraryRoots: ["/photos", "/photos/stored"] }));

    expect(await invoke(CHANNELS.count, REQUEST)).toEqual({ ok: true, itemCount: 7 });
    expect(await invoke(CHANNELS.forget, REQUEST)).toEqual({ ok: true, itemCount: 3 });
    const [folderPath, scope] = mocks.forget.mock.lastCall!;
    expect(folderPath).toBe("/photos");
    expect(scope.contains("/photos/a.jpg")).toBe(true);
    expect(scope.contains("/photos/stored/a.jpg")).toBe(false);
  });

  it.each([
    undefined,
    null,
    "/photos",
    {},
    { folderPath: "/photos" },
    { folderPath: 5, keptFolders: [] },
    { folderPath: "/photos", keptFolders: "/other" },
    { folderPath: "/photos", keptFolders: ["/other", null] },
  ])("answer %j with a failure", async (value) => {
    expect(await invoke(CHANNELS.count, value)).toMatchObject({ ok: false });
    expect(await invoke(CHANNELS.forget, value, { stopRunningWork: true })).toMatchObject({
      ok: false,
      reason: "failed",
    });
    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.stopRunningJobs).not.toHaveBeenCalled();
    expect(mocks.forget).not.toHaveBeenCalled();
  });

  it("stop running work only for the value true", async () => {
    const work: RunningWorkItem = { id: "1", kind: "job", label: "Analyze photos", state: "running" };
    mocks.listRunningWork.mockReturnValue([work]);
    for (const options of [undefined, null, true, "yes", {}, { stopRunningWork: "yes" }, { stopRunningWork: 1 }]) {
      expect(await invoke(CHANNELS.forget, REQUEST, options)).toMatchObject({
        reason: "running-work",
        runningWork: [work],
      });
    }
    expect(mocks.stopRunningJobs).not.toHaveBeenCalled();
    expect(await invoke(CHANNELS.forget, REQUEST, { stopRunningWork: true })).toMatchObject({ ok: true });
  });

  it("send the progress to the window, and go on when it is gone", async () => {
    mocks.forget.mockImplementation(async (_folderPath: string, _scope: unknown, options: ForgetFolderOptions) => {
      options.onProgress({ deletedCount: 50, totalCount: 120 });
      return { status: "done", itemCount: 120, deletedFaceIds: new Set() };
    });
    expect(await invoke(CHANNELS.forget, REQUEST)).toMatchObject({ ok: true });
    expect(sender.send.mock.calls).toEqual([[CHANNELS.progress, { deletedCount: 50, totalCount: 120 }]]);

    sender.isDestroyed.mockReturnValue(true);
    expect(await invoke(CHANNELS.forget, REQUEST)).toMatchObject({ ok: true });
    expect(sender.send).toHaveBeenCalledTimes(1);

    sender.isDestroyed.mockReturnValue(false);
    sender.send.mockImplementation(() => {
      throw new Error("Object has been destroyed");
    });
    expect(await invoke(CHANNELS.forget, REQUEST)).toMatchObject({ ok: true });
  });
});

describe("a folder list that is not known", () => {
  it.each(["default", "second"] as const)("deletes nothing when it is damaged (%s)", async (id) => {
    fs.writeFileSync(openLibrary(id), "{ damaged");
    await expectRefusedAsUnknownList();
  });

  it.each(["default", "second"] as const)(
    "deletes nothing until a restart when it was damaged and then saved again (%s)",
    async (id) => {
      const listFile = openLibrary(id);
      fs.writeFileSync(listFile, "{ damaged");
      const settings = await readSettings(electron.userData);
      await writeSettings(electron.userData, { ...settings, libraryRoots: ["/photos"] });
      expect(JSON.parse(fs.readFileSync(listFile, "utf-8")).libraryRoots).toEqual(["/photos"]);
      await expectRefusedAsUnknownList();

      __resetActiveLibraryForTesting();
      resolveActiveLibrary(electron.userData);
      expect(await invoke(CHANNELS.forget, REQUEST)).toMatchObject({ ok: true });
    },
  );

  // A folder in place of the file gives a read error on every system.
  it.each(["default", "second"] as const)("deletes nothing when it cannot be read (%s)", async (id) => {
    fs.mkdirSync(openLibrary(id));
    await expectRefusedAsUnknownList();
  });

  it("deletes nothing when a newer version wrote it", async () => {
    fs.writeFileSync(openLibrary("second"), JSON.stringify({ version: 2, libraryRoots: [] }));
    await expectRefusedAsUnknownList();
  });
});
