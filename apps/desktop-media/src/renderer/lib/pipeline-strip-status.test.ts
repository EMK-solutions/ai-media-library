import { describe, expect, it } from "vitest";
import type { FolderAiCoverageReport, PhotoPendingFolderIconTint } from "../../shared/ipc";
import { photoStripStatus } from "./pipeline-strip-status";
import type { WorkStatus } from "./work-status";

const TOTAL = 10;
type Counts = [done: number, failed: number];

function pipeline([doneCount, failedCount]: Counts, totalImages = TOTAL): FolderAiCoverageReport["photo"] {
  return { doneCount, failedCount, totalImages, label: "partial" };
}

function coverage(photo: Counts, face: Counts, semantic: Counts, total = TOTAL): FolderAiCoverageReport {
  // Only these three jobs are read.
  return {
    photo: pipeline(photo, total),
    face: pipeline(face, total),
    semantic: pipeline(semantic, total),
  } as FolderAiCoverageReport;
}

const DONE: Counts = [TOTAL, 0];

describe("photoStripStatus", () => {
  it.each<[string, FolderAiCoverageReport, Record<PhotoPendingFolderIconTint, WorkStatus>]>([
    ["only the analysis is open", coverage([4, 0], DONE, DONE), { red: "failed", amber: "attention", green: "notStarted" }],
    [
      "only the analysis is open and other files failed",
      coverage([1, 0], [9, 1], [8, 2]),
      { red: "failed", amber: "attention", green: "notStarted" },
    ],
    [
      "only the analysis is open and was not started",
      coverage([0, 0], DONE, DONE),
      { red: "notStarted", amber: "notStarted", green: "notStarted" },
    ],
    [
      "other work is open too",
      coverage([4, 0], [3, 0], DONE),
      { red: "inProgress", amber: "inProgress", green: "notStarted" },
    ],
    [
      "nothing was started",
      coverage([0, 0], [0, 0], [0, 0]),
      { red: "notStarted", amber: "notStarted", green: "notStarted" },
    ],
    ["the analysis is finished", coverage([9, 1], DONE, DONE), { red: "done", amber: "done", green: "done" }],
    ["every file failed", coverage([0, TOTAL], DONE, DONE), { red: "failed", amber: "failed", green: "failed" }],
    ["there are no photos", coverage([0, 0], [0, 0], [0, 0], 0), { red: "empty", amber: "empty", green: "empty" }],
  ])("%s", (_name, report, expected) => {
    for (const tint of ["red", "amber", "green"] as const) {
      expect(photoStripStatus(report, tint)).toBe(expected[tint]);
    }
  });
});
