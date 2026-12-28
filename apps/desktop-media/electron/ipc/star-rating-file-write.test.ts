import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  write: vi.fn(),
  readFile: vi.fn(),
  isUnknown: vi.fn(),
  storeFile: vi.fn(),
  markFailed: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("electron", () => ({ BrowserWindow: { getAllWindows: () => [] } }));
vi.mock("../db/file-identity", () => ({ refreshObservedStateForPaths: async () => ({}) }));
vi.mock("../db/media-item-metadata", () => ({
  getMediaItemMetadataByPaths: () => ({}),
  readStarRatingOfFile: mocks.readFile,
  upsertMediaItemFromFilePath: mocks.upsert,
}));
vi.mock("../db/star-rating-review", () => ({
  isFileStarRatingUnknown: mocks.isUnknown,
  storeFileStarRating: mocks.storeFile,
  markStarRatingWriteFailed: mocks.markFailed,
}));
vi.mock("../lib/write-star-rating-exiftool", () => ({ writeStarRatingToMediaFile: mocks.write }));

import { writeStarRatingIntoFile } from "./star-rating-file-write";

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.write.mockResolvedValue(undefined);
});

describe("writeStarRatingIntoFile", () => {
  it("tells the catalog which rating is in the file now", async () => {
    await writeStarRatingIntoFile("/a.jpg", 5, "library");
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ filePath: "/a.jpg", writtenStarRating: 5 }));
    expect(mocks.markFailed).not.toHaveBeenCalled();
  });

  it("learns the rating of the file before it lists a failed write of an old photo", async () => {
    mocks.write.mockRejectedValue(new Error("read-only"));
    mocks.isUnknown.mockReturnValue(true);
    mocks.readFile.mockResolvedValue(3);
    await expect(writeStarRatingIntoFile("/a.jpg", 5, "library")).rejects.toThrow("read-only");
    expect(mocks.storeFile).toHaveBeenCalledWith("/a.jpg", 3, "library");
    expect(mocks.storeFile.mock.invocationCallOrder[0]).toBeLessThan(mocks.markFailed.mock.invocationCallOrder[0]!);
  });

  it("lists the photo also when the file cannot be read", async () => {
    mocks.write.mockRejectedValue(new Error("missing"));
    mocks.isUnknown.mockReturnValue(true);
    mocks.readFile.mockRejectedValue(new Error("missing"));
    await expect(writeStarRatingIntoFile("/a.jpg", 5, "library")).rejects.toThrow("missing");
    expect(mocks.storeFile).not.toHaveBeenCalled();
    expect(mocks.markFailed).toHaveBeenCalledWith("/a.jpg", 5, "library");
  });
});
