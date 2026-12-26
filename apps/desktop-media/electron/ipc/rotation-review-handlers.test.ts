import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IPC_CHANNELS } from "../../src/shared/ipc";

type Handler = (event: unknown, request: unknown) => Promise<unknown>;

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  applyRotation: vi.fn(),
}));

vi.mock("electron", () => ({
  ipcMain: {
    handle: (channel: string, handler: unknown): void => {
      mocks.handlers.set(channel, handler);
    },
  },
}));
vi.mock("../db/rotation-review-mutations", () => ({
  applyWrongRotationToMediaItem: mocks.applyRotation,
  dismissWrongRotationSuggestion: vi.fn(),
}));

import { closeUserFileWrites, reopenUserFileWrites } from "../lib/user-file-writes";
import { registerRotationReviewHandlers } from "./rotation-review-handlers";

function rotate(): Promise<unknown> {
  const handler = mocks.handlers.get(IPC_CHANNELS.applyWrongRotationToMediaItem) as Handler;
  return handler({}, { mediaItemId: "item", angleClockwise: 90 });
}

/** True when no write holds a token right now. */
async function areAllWritesEnded(): Promise<boolean> {
  const ended = await closeUserFileWrites(0);
  reopenUserFileWrites();
  return ended;
}

beforeEach(() => {
  mocks.applyRotation.mockReset();
  registerRotationReviewHandlers();
});

afterEach(() => {
  reopenUserFileWrites();
});

describe("rotation and file writes", () => {
  it("changes nothing while file writes are closed", async () => {
    await closeUserFileWrites(0);

    expect(await rotate()).toEqual({ success: false, error: "The app is restarting." });
    expect(mocks.applyRotation).not.toHaveBeenCalled();
  });

  it("holds the token until the rotation is done", async () => {
    let endRotation = (_result: unknown): void => undefined;
    mocks.applyRotation.mockReturnValue(
      new Promise((resolve) => {
        endRotation = resolve;
      }),
    );

    const result = rotate();
    expect(await areAllWritesEnded()).toBe(false);

    endRotation({ success: true });
    expect(await result).toEqual({ success: true });
    expect(await areAllWritesEnded()).toBe(true);
  });

  it("releases the token when the rotation fails", async () => {
    mocks.applyRotation.mockRejectedValue(new Error("disk is gone"));

    await expect(rotate()).rejects.toThrow("disk is gone");
    expect(await areAllWritesEnded()).toBe(true);
  });
});
