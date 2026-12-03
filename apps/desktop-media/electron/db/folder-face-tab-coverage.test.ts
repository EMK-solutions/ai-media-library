import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildFolderFaceTabCoverageQuery } from "./folder-face-tab-coverage-sql";

const prepared: string[] = [];

const mockDb = {
  prepare: (sql: string) => ({
    get: () => {
      prepared.push(sql);
      return undefined;
    },
    all: () => {
      prepared.push(sql);
      return [
        { kind: "image", total: 10, done_count: 4, failed_count: 1 },
        { kind: "video", total: 3, done_count: 2, failed_count: 0 },
      ];
    },
  }),
};

vi.mock("./client", () => ({
  getDesktopDatabase: () => mockDb,
}));

vi.mock("./folder-analysis-status", () => ({
  DEFAULT_LIBRARY_ID: "local-default",
}));

import { getFolderFaceTabCoverage } from "./folder-face-tab-coverage";

describe("buildFolderFaceTabCoverageQuery", () => {
  it("scans images and videos by media_kind and skips face, speech, and geo work", () => {
    const query = buildFolderFaceTabCoverageQuery({
      folderPath: "C:\\photos",
      recursive: true,
      libraryId: "lib",
    });
    expect(query).not.toBeNull();
    const sql = query?.sql ?? "";
    expect(sql).toContain("mi.media_kind = 'image'");
    expect(sql).toContain("mi.media_kind = 'video'");
    expect(sql).toContain("source_path LIKE ?");
    expect(sql).not.toContain("media_face_instances");
    expect(sql).not.toContain("ai_metadata");
    expect(sql).not.toContain("json_extract");
    expect(sql).not.toContain("speech_");
    expect(sql).not.toContain("GROUP BY");
    expect(sql).not.toContain("face_stream_cancelled");
  });

  it("adds the cancel predicate only when the worker is watching", () => {
    const query = buildFolderFaceTabCoverageQuery({
      folderPath: "C:\\photos",
      recursive: false,
      libraryId: "lib",
      watchCancellation: true,
    });
    expect(query?.sql).toContain("face_stream_cancelled() = 0");
    expect(query?.args).toEqual(["lib", "C:\\photos\\%", "C:\\photos\\", "\\", "lib", "C:\\photos\\%", "C:\\photos\\", "\\"]);
  });
});

describe("getFolderFaceTabCoverage", () => {
  beforeEach(() => {
    prepared.length = 0;
  });

  it("fills face kinds and keeps the video file count when detection on videos is off", () => {
    const coverage = getFolderFaceTabCoverage({
      folderPath: "C:\\photos",
      recursive: true,
      includeVideosInFaceCoverage: false,
      database: mockDb,
    });
    expect(coverage.totalImages).toBe(10);
    expect(coverage.faceKinds?.images).toMatchObject({ doneCount: 4, failedCount: 1, totalImages: 10, label: "partial" });
    expect(coverage.faceKinds?.videosInScope).toBe(false);
    expect(coverage.faceKinds?.videos.totalImages).toBe(0);
    expect(coverage.speech.totalImages).toBe(3);
    expect(coverage.photo.totalImages).toBe(0);
    expect(coverage.geo.images.total).toBe(0);
    expect(prepared.some((sql) => sql.includes("ai_metadata"))).toBe(false);
  });

  it("counts video face progress when video detection is on", () => {
    const coverage = getFolderFaceTabCoverage({
      folderPath: "C:\\photos",
      recursive: true,
      includeVideosInFaceCoverage: true,
      database: mockDb,
    });
    expect(coverage.faceKinds?.videosInScope).toBe(true);
    expect(coverage.faceKinds?.videos).toMatchObject({ doneCount: 2, failedCount: 0, totalImages: 3, label: "partial" });
    expect(coverage.face).toMatchObject({ doneCount: 6, failedCount: 1, totalImages: 13 });
  });
});
