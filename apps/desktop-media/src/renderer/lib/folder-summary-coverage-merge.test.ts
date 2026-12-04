import { describe, expect, it } from "vitest";
import type { FolderAiCoverageReport, FolderAiPipelineCounts } from "../../shared/ipc";
import { mergeFolderCoverageSections } from "./folder-summary-coverage-merge";

function counts(done: number): FolderAiPipelineCounts {
  return {
    doneCount: done,
    failedCount: 0,
    totalImages: 10,
    label: done === 10 ? "done" : "partial",
  };
}

function report(photoDone: number, speechDone: number): FolderAiCoverageReport {
  return {
    folderPath: "C:\\photos",
    recursive: true,
    totalImages: 10,
    photo: counts(photoDone),
    face: counts(0),
    semantic: counts(0),
    rotation: counts(0),
    speech: counts(speechDone),
    geo: {
      images: { total: 1, withGpsCount: 0, withoutGpsCount: 1, locationDetailsDoneCount: 0 },
      videos: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
    },
  };
}

describe("mergeFolderCoverageSections", () => {
  it("replaces only the requested card", () => {
    const merged = mergeFolderCoverageSections(report(1, 4), report(9, 0), ["photo"]);
    expect(merged.photo.doneCount).toBe(9);
    expect(merged.speech.doneCount).toBe(4);
  });
});
