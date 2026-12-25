import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIBRARY_PROFILE_IPC_CHANNELS } from "../../src/shared/library-profile-ipc";

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const electron = vi.hoisted(() => ({ userData: "", handlers: new Map<string, unknown>() }));

vi.mock("electron", () => ({
  app: { getPath: (): string => electron.userData },
  ipcMain: {
    handle: (channel: string, handler: unknown): void => {
      electron.handlers.set(channel, handler);
    },
  },
}));

import { registerLibraryProfileHandlers } from "./library-profile-handlers";

const CHANNELS = LIBRARY_PROFILE_IPC_CHANNELS;

beforeEach(() => {
  electron.userData = fs.mkdtempSync(path.join(os.tmpdir(), "emk-library-handlers-test-"));
  electron.handlers.clear();
  registerLibraryProfileHandlers();
});

afterEach(() => {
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
    const { list, getOpenLibraryId, create, rename, remove, restore } = CHANNELS;
    expect([...electron.handlers.keys()].sort()).toEqual(
      [list, getOpenLibraryId, create, rename, remove, restore].sort(),
    );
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
  });

  it("refuses a restore name of the wrong type", async () => {
    const id = await createDocuments();
    await invoke(CHANNELS.remove, id);

    expect(await invoke(CHANNELS.restore, id, null)).toMatchObject({ ok: false, reason: "invalid-name" });
  });
});
