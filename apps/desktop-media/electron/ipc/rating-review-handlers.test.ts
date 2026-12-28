import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RATING_REVIEW_IPC_CHANNELS } from "../../src/shared/rating-review-ipc";

type Handler = (event: unknown, ...args: unknown[]) => Promise<unknown>;

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  read: vi.fn(),
  keep: vi.fn(),
  take: vi.fn(),
  write: vi.fn(),
  notify: vi.fn(),
  readSettings: vi.fn(),
}));

vi.mock("electron", () => ({
  app: { getPath: (): string => "user-data" },
  ipcMain: { handle: (channel: string, handler: unknown): void => void mocks.handlers.set(channel, handler) },
}));
vi.mock("../db/folder-analysis-status", () => ({ DEFAULT_LIBRARY_ID: "library" }));
vi.mock("../db/star-rating-review", () => ({
  readStarRatingReviews: mocks.read,
  keepAppStarRatings: mocks.keep,
  takeFileStarRatings: mocks.take,
  listStarRatingReviews: () => ({ items: [], total: 0 }),
}));
vi.mock("./star-rating-file-write", () => ({
  writeStarRatingIntoFile: mocks.write,
  notifyRendererMetadataRefresh: mocks.notify,
}));
vi.mock("../storage", () => ({ readSettings: mocks.readSettings }));

import { closeUserFileWrites, reopenUserFileWrites } from "../lib/user-file-writes";
import { registerRatingReviewHandlers } from "./rating-review-handlers";

const CHANGED = { mediaItemId: "1", sourcePath: "/a.jpg", starRating: 4, reason: "file-changed" };
const FAILED = { mediaItemId: "2", sourcePath: "/b.jpg", starRating: 5, reason: "write-failed" };
let reviews = [CHANGED, FAILED];

const resolve = (...args: unknown[]): Promise<unknown> =>
  (mocks.handlers.get(RATING_REVIEW_IPC_CHANNELS.resolve) as Handler)({}, ...args);
const setWriteIntoFiles = (isEnabled: boolean): void => {
  mocks.readSettings.mockResolvedValue({ folderScanning: { writeEmbeddedMetadataOnUserEdit: isEnabled } });
};

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  reviews = [CHANGED, FAILED];
  mocks.read
    .mockReset()
    .mockImplementation((ids: string[] | "all") => reviews.filter((r) => ids === "all" || ids.includes(r.mediaItemId)));
  mocks.keep.mockReset();
  mocks.take.mockReset().mockReturnValue(["/a.jpg"]);
  mocks.write.mockReset().mockResolvedValue(undefined);
  mocks.notify.mockReset();
  setWriteIntoFiles(false);
  registerRatingReviewHandlers();
});
afterEach(() => {
  reopenUserFileWrites();
  vi.restoreAllMocks();
});

describe("rating review", () => {
  it("keeps the ratings of the app without touching files", async () => {
    expect(await resolve("all", "app")).toEqual({ ok: true, failedWrites: 0 });
    expect(mocks.keep).toHaveBeenCalledWith(["1", "2"]);
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("writes kept ratings when the user wants them in the files, but not again after a failed write", async () => {
    setWriteIntoFiles(true);
    await resolve(["1", "2"], "app");
    expect(mocks.write.mock.calls).toEqual([["/a.jpg", 4, "library"]]);
    expect(mocks.keep).toHaveBeenCalledWith(["2"]);
  });

  it("does not write a rating that the user replaced while other files were written", async () => {
    mocks.write.mockImplementationOnce(async () => {
      reviews = [CHANGED];
    });
    await resolve("all", "retry");
    expect(mocks.write.mock.calls).toEqual([["/a.jpg", 4, "library"]]);
  });

  it("tries failed writes again and counts those that fail once more", async () => {
    mocks.write.mockRejectedValueOnce(new Error("read-only"));
    expect(await resolve("all", "retry")).toEqual({ ok: true, failedWrites: 1 });
    expect(mocks.write).toHaveBeenCalledTimes(2);
  });

  it("takes the ratings of the files and shows them", async () => {
    expect(await resolve(["1"], "file")).toEqual({ ok: true, failedWrites: 0 });
    expect(mocks.keep).not.toHaveBeenCalled();
    expect(mocks.notify).toHaveBeenCalledWith(["/a.jpg"], "library");
  });

  it("changes nothing for an unknown request or while the app restarts", async () => {
    expect(await resolve([1], "app")).toMatchObject({ ok: false });
    expect(await resolve("all", "other")).toMatchObject({ ok: false });
    await closeUserFileWrites(0);
    expect(await resolve("all", "app")).toEqual({ ok: false, error: "The app is restarting." });
    expect(mocks.keep).not.toHaveBeenCalled();
  });
});
