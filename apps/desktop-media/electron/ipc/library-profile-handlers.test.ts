import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIBRARY_PROFILE_IPC_CHANNELS, type RunningWorkItem } from "../../src/shared/library-profile-ipc";
import {
  __resetActiveLibraryForTesting,
  protectActiveLibraryRoots,
  setActiveLibraryOpenState,
} from "../library-profiles/active-library";
import { __resetSwitchLibraryForTesting } from "../library-profiles/switch-library";

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const electron = vi.hoisted(() => ({ userData: "", handlers: new Map<string, unknown>() }));
const deps = vi.hoisted(() => ({
  listRunningWork: vi.fn((): RunningWorkItem[] => []),
  stopRunningWork: vi.fn(async () => true),
  restartApp: vi.fn(async () => undefined),
}));

vi.mock("electron", () => ({
  app: { getPath: (): string => electron.userData },
  ipcMain: {
    handle: (channel: string, handler: unknown): void => {
      electron.handlers.set(channel, handler);
    },
  },
}));

vi.mock("../library-profiles/restart-app", () => ({ restartApp: deps.restartApp }));
vi.mock("../library-profiles/running-work", () => ({
  listRunningWork: deps.listRunningWork,
  stopRunningWork: deps.stopRunningWork,
}));

import { registerLibraryProfileHandlers } from "./library-profile-handlers";

const CHANNELS = LIBRARY_PROFILE_IPC_CHANNELS;

beforeEach(() => {
  electron.userData = fs.mkdtempSync(path.join(os.tmpdir(), "emk-library-handlers-test-"));
  electron.handlers.clear();
  vi.clearAllMocks();
  registerLibraryProfileHandlers();
});

afterEach(() => {
  __resetSwitchLibraryForTesting();
  __resetActiveLibraryForTesting();
  fs.rmSync(electron.userData, { recursive: true, force: true });
});

async function invoke(channel: string, ...args: unknown[]): Promise<unknown> {
  return (electron.handlers.get(channel) as Handler)({}, ...args);
}

async function createDocuments(): Promise<string> {
  const result = (await invoke(CHANNELS.create, "Documents")) as { library: { id: string } };
  return result.library.id;
}

describe("library profile handlers", () => {
  it("registers each channel", () => {
    expect([...electron.handlers.keys()].sort()).toEqual(Object.values(CHANNELS).sort());
  });

  it("passes the arguments on", async () => {
    const id = await createDocuments();

    expect(await invoke(CHANNELS.getOpenLibraryId)).toBe("default");
    expect(await invoke(CHANNELS.rename, id, "Papers")).toMatchObject({ ok: true, library: { name: "Papers" } });
    expect(await invoke(CHANNELS.remove, id)).toMatchObject({ ok: true, library: { id } });
    expect(await invoke(CHANNELS.restore, id)).toMatchObject({ ok: true, library: { name: "Papers" } });
    await invoke(CHANNELS.remove, id);
    expect(await invoke(CHANNELS.restore, id, "Scans")).toMatchObject({ ok: true, library: { name: "Scans" } });
    expect(await invoke(CHANNELS.list)).toMatchObject({
      ok: true,
      libraries: [{ id: "default" }, { id, name: "Scans", removedAt: null }],
    });
  });

  it.each([undefined, null, 5, {}, ["Documents"]])("answers %j with a failure", async (value) => {
    const id = await createDocuments();

    expect(await invoke(CHANNELS.create, value)).toMatchObject({ ok: false, reason: "invalid-name" });
    expect(await invoke(CHANNELS.rename, id, value)).toMatchObject({ ok: false, reason: "invalid-name" });
    expect(await invoke(CHANNELS.rename, value, "Papers")).toMatchObject({ ok: false, reason: "unknown-library" });
    expect(await invoke(CHANNELS.remove, value)).toMatchObject({ ok: false, reason: "unknown-library" });
    expect(await invoke(CHANNELS.restore, value)).toMatchObject({ ok: false, reason: "unknown-library" });
    expect(await invoke(CHANNELS.switchTo, value)).toMatchObject({ ok: false, reason: "unknown-library" });
  });

  it("refuses a restore name of the wrong type", async () => {
    const id = await createDocuments();
    await invoke(CHANNELS.remove, id);

    expect(await invoke(CHANNELS.restore, id, null)).toMatchObject({ ok: false, reason: "invalid-name" });
  });

  it("stops running work only for the value true", async () => {
    const id = await createDocuments();
    const work: RunningWorkItem = { id: "1", kind: "job", label: "Analyze photos", state: "running" };
    deps.listRunningWork.mockReturnValue([work]);

    for (const options of [undefined, null, true, {}, { stopRunningWork: "true" }, { stopRunningWork: 1 }]) {
      expect(await invoke(CHANNELS.switchTo, id, options)).toMatchObject({
        reason: "running-work",
        runningWork: [work],
      });
    }
    expect(deps.stopRunningWork).not.toHaveBeenCalled();
    expect(deps.restartApp).not.toHaveBeenCalled();

    expect(await invoke(CHANNELS.switchTo, id, { stopRunningWork: true })).toEqual({ ok: true });
    expect(deps.stopRunningWork).toHaveBeenCalledOnce();
    expect(deps.restartApp).toHaveBeenCalledOnce();
  });

  it("answers with the notices of the open library", async () => {
    expect(await invoke(CHANNELS.getNotices)).toEqual([]);
    protectActiveLibraryRoots();
    expect(await invoke(CHANNELS.getNotices)).toEqual(["folders-not-saved"]);
  });

  it("checks a folder against the other libraries", async () => {
    const id = await createDocuments();
    const folder = path.join(electron.userData, "photos");
    const libraryDir = path.join(electron.userData, "libraries", id);
    fs.mkdirSync(libraryDir, { recursive: true });
    fs.writeFileSync(
      path.join(libraryDir, "library-settings.json"),
      JSON.stringify({ version: 1, libraryRoots: [folder] }),
    );

    expect(await invoke(CHANNELS.checkFolder, folder)).toEqual({
      ok: false,
      message: 'This folder is already in the library "Documents".',
    });
    expect(await invoke(CHANNELS.checkFolder, `${folder}2`)).toEqual({ ok: true });
    for (const value of [undefined, null, 5, {}, [folder]]) {
      expect(await invoke(CHANNELS.checkFolder, value)).toEqual({ ok: true });
    }
  });

  it("reopens only a library that failed to open", async () => {
    expect(await invoke(CHANNELS.reopen)).toMatchObject({ ok: false, reason: "already-open" });
    setActiveLibraryOpenState("failed");
    expect(await invoke(CHANNELS.reopen)).toEqual({ ok: true });
    expect(deps.restartApp).toHaveBeenCalledOnce();
  });
});
