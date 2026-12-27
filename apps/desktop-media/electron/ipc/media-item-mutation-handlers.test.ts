import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IPC_CHANNELS } from "../../src/shared/ipc";

type Handler = (event: unknown, request: unknown) => Promise<unknown>;

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  updateDb: vi.fn(),
  writeFile: vi.fn(),
  refreshState: vi.fn(),
  readSettings: vi.fn(),
  markFailed: vi.fn(),
}));

vi.mock("electron", () => ({
  app: { getPath: (): string => "user-data" },
  BrowserWindow: { getAllWindows: (): unknown[] => [] },
  ipcMain: {
    handle: (channel: string, handler: unknown): void => {
      mocks.handlers.set(channel, handler);
    },
  },
}));
vi.mock("../db/media-item-star-rating-update", () => ({ updateMediaItemStarRatingInDb: mocks.updateDb }));
vi.mock("../db/media-item-metadata", () => ({
  getMediaItemMetadataByPaths: () => ({}),
  upsertMediaItemFromFilePath: vi.fn(),
}));
vi.mock("../db/star-rating-review", () => ({ isFileStarRatingUnknown: () => false, markStarRatingWriteFailed: mocks.markFailed }));
vi.mock("../db/folder-analysis-status", () => ({ DEFAULT_LIBRARY_ID: "library" }));
vi.mock("../db/file-identity", () => ({ refreshObservedStateForPaths: mocks.refreshState }));
vi.mock("../lib/write-star-rating-exiftool", () => ({ writeStarRatingToMediaFile: mocks.writeFile }));
vi.mock("../storage", () => ({ readSettings: mocks.readSettings }));

import { closeUserFileWrites, reopenUserFileWrites } from "../lib/user-file-writes";
import { registerMediaItemMutationHandlers } from "./media-item-mutation-handlers";

function rate(): Promise<unknown> {
  const handler = mocks.handlers.get(IPC_CHANNELS.setMediaItemStarRating) as Handler;
  return handler({}, { sourcePath: "/photos/a.jpg", starRating: 4 });
}

/** True when no write holds a token right now. */
async function areAllWritesEnded(): Promise<boolean> {
  const ended = await closeUserFileWrites(0);
  reopenUserFileWrites();
  return ended;
}

function setWriteIntoFiles(isEnabled: boolean): void {
  mocks.readSettings.mockResolvedValue({ folderScanning: { writeEmbeddedMetadataOnUserEdit: isEnabled } });
}

beforeEach(() => {
  vi.stubEnv("EMK_E2E_RUN_PIPELINES_UI", "");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  mocks.updateDb.mockReset().mockResolvedValue({ ok: true, metadata: { sourcePath: "/photos/a.jpg", starRating: 4 } });
  mocks.writeFile.mockReset().mockResolvedValue(undefined);
  mocks.markFailed.mockReset();
  mocks.refreshState.mockReset().mockResolvedValue({});
  setWriteIntoFiles(true);
  registerMediaItemMutationHandlers();
});

afterEach(() => {
  reopenUserFileWrites();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("star rating and file writes", () => {
  it("changes nothing while file writes are closed", async () => {
    await closeUserFileWrites(0);

    expect(await rate()).toEqual({ success: false, error: "The app is restarting." });
    expect(mocks.updateDb).not.toHaveBeenCalled();
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });

  it("holds the token until the background write ends", async () => {
    let endWrite = (): void => undefined;
    mocks.writeFile.mockReturnValue(
      new Promise<void>((resolve) => {
        endWrite = resolve;
      }),
    );

    expect(await rate()).toMatchObject({ success: true, embeddedWrite: { attempted: true, awaited: false } });
    expect(await areAllWritesEnded()).toBe(false);

    endWrite();
    await vi.waitFor(async () => expect(await areAllWritesEnded()).toBe(true));
  });

  it("releases the token when the background work fails", async () => {
    let failRefresh = (_error: Error): void => undefined;
    mocks.refreshState.mockReturnValue(
      new Promise((_resolve, reject) => {
        failRefresh = reject;
      }),
    );

    expect(await rate()).toMatchObject({ success: true });
    expect(await areAllWritesEnded()).toBe(false);

    failRefresh(new Error("disk is gone"));
    await vi.waitFor(async () => expect(await areAllWritesEnded()).toBe(true));
  });

  it("puts the photo on the review list only when the write itself fails", async () => {
    await rate();
    await vi.waitFor(async () => expect(await areAllWritesEnded()).toBe(true));
    expect(mocks.markFailed).not.toHaveBeenCalled();

    mocks.writeFile.mockRejectedValueOnce(new Error("read-only"));
    expect(await rate()).toMatchObject({ success: true });
    await vi.waitFor(() => expect(mocks.markFailed).toHaveBeenCalledWith("/photos/a.jpg", 4, "library"));
  });

  it("releases the token at once without a file write", async () => {
    setWriteIntoFiles(false);
    expect(await rate()).toMatchObject({ success: true, embeddedWrite: { attempted: false } });
    expect(await areAllWritesEnded()).toBe(true);
  });

  it("releases the token when the database update is refused or fails", async () => {
    mocks.updateDb.mockResolvedValueOnce({ ok: false, error: "not found" });
    expect(await rate()).toEqual({ success: false, error: "not found" });
    expect(await areAllWritesEnded()).toBe(true);

    mocks.updateDb.mockRejectedValueOnce(new Error("locked"));
    await expect(rate()).rejects.toThrow("locked");
    expect(await areAllWritesEnded()).toBe(true);
  });
});
