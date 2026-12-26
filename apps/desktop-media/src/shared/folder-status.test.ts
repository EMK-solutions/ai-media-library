import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOLDER_STATUS_JOBS,
  FOLDER_STATUS_JOBS,
  folderStatusProgressFromCoverage,
  folderWorkStatus,
  jobWorkStatus,
  sanitizeFolderStatusJobs,
  withFolderStatusJob,
  type FolderStatusJobId,
  type FolderStatusProgress,
  type JobProgress,
  type JobWorkStatus,
} from "./folder-status";
import type { FolderAiCoverageReport, FolderAiPipelineCounts } from "./ipc";

const progress = (done: number, failed: number, total: number): JobProgress => ({ done, failed, total });

const NO_FILES = progress(0, 0, 0);
const OPEN = progress(0, 0, 10);
const PARTLY = progress(4, 0, 10);
const DONE = progress(10, 0, 10);
const DONE_SOME_FAILED = progress(7, 3, 10);
const FAILED = progress(0, 10, 10);

describe("jobWorkStatus", () => {
  it.each<[string, JobProgress, JobWorkStatus]>([
    ["no files", NO_FILES, "empty"],
    ["nothing processed", OPEN, "notStarted"],
    ["work left", PARTLY, "inProgress"],
    ["one failed file and work left", progress(0, 1, 10), "inProgress"],
    ["all failed", FAILED, "failed"],
    ["some failed", DONE_SOME_FAILED, "done"],
    ["all done", DONE, "done"],
    ["more processed than files", progress(9, 3, 10), "done"],
  ])("%s", (_name, jobProgress, expected) => {
    expect(jobWorkStatus(jobProgress)).toBe(expected);
  });
});

describe("folderWorkStatus", () => {
  const all = FOLDER_STATUS_JOBS;
  const everyJob = (jobProgress: JobProgress): FolderStatusProgress =>
    Object.fromEntries(all.map((job) => [job, jobProgress]));

  it.each<[string, FolderStatusProgress | undefined, readonly FolderStatusJobId[], JobWorkStatus | null]>([
    ["no jobs selected", { photo: OPEN }, [], "empty"],
    ["no jobs selected and no counts", undefined, [], "empty"],
    ["no counts", undefined, ["photo"], null],
    ["a selected job is missing", { photo: DONE }, ["photo", "face"], null],
    ["an open job that is not selected", { photo: OPEN, face: DONE }, ["face"], "done"],
    ["a failed job that is not selected", { photo: FAILED, face: OPEN }, ["face"], "notStarted"],
    ["speech without videos", { face: DONE, speech: NO_FILES }, ["face", "speech"], "done"],
    ["geo-location without GPS", { face: OPEN, geo: NO_FILES }, ["face", "geo"], "notStarted"],
    ["every job without files", everyJob(NO_FILES), all, "empty"],
    ["all not started", everyJob(OPEN), all, "notStarted"],
    ["one done and one not started", { face: DONE, photo: OPEN }, ["face", "photo"], "inProgress"],
    ["one done and one partly done", { face: DONE, photo: PARTLY }, ["face", "photo"], "inProgress"],
    ["one failed and one not started", { face: FAILED, photo: OPEN }, ["face", "photo"], "inProgress"],
    ["one all failed and one done", { face: FAILED, photo: DONE }, ["face", "photo"], "done"],
    ["all jobs all failed", everyJob(FAILED), all, "failed"],
    ["all failed, skipping a job without files", { face: FAILED, speech: NO_FILES }, ["face", "speech"], "failed"],
    ["finished with some failed files", everyJob(DONE_SOME_FAILED), all, "done"],
  ])("%s", (_name, folderProgress, jobs, expected) => {
    expect(folderWorkStatus(folderProgress, jobs)).toBe(expected);
  });
});

describe("folderStatusProgressFromCoverage", () => {
  const counts = (doneCount: number, failedCount: number, totalImages: number): FolderAiPipelineCounts => ({
    doneCount,
    failedCount,
    totalImages,
    label: "partial",
  });

  it("has all six jobs, with geo-location from GPS and not from the file path", () => {
    const coverage: FolderAiCoverageReport = {
      folderPath: "C:\\Photos",
      recursive: true,
      totalImages: 10,
      semantic: counts(1, 2, 10),
      face: counts(3, 1, 12),
      photo: counts(5, 0, 10),
      rotation: counts(6, 1, 10),
      speech: counts(1, 1, 2),
      geo: {
        images: { total: 10, withGpsCount: 6, withoutGpsCount: 4, locationDetailsDoneCount: 3 },
        videos: { total: 2, withGpsCount: 1, withoutGpsCount: 1, locationDetailsDoneCount: 1 },
        locationDetails: { doneCount: 4, totalWithGps: 7, label: "partial" },
        pathLlmLocationDetails: {
          doneCount: 9,
          totalImages: 10,
          filesWithCountry: 9,
          filesWithArea: 0,
          filesWithCity: 0,
          label: "partial",
        },
      },
    };
    expect(folderStatusProgressFromCoverage(coverage)).toEqual({
      semantic: progress(1, 2, 10),
      face: progress(3, 1, 12),
      photo: progress(5, 0, 10),
      rotation: progress(6, 1, 10),
      speech: progress(1, 1, 2),
      geo: progress(4, 0, 7),
    });
  });
});

describe("sanitizeFolderStatusJobs", () => {
  it.each<[unknown, FolderStatusJobId[]]>([
    ["red", ["semantic", "face", "photo"]],
    ["amber", ["semantic", "face", "photo"]],
    ["green", ["semantic", "face"]],
    ["gray", ["semantic", "face"]],
    [undefined, ["semantic", "face", "photo"]],
    [7, ["semantic", "face", "photo"]],
  ])("was never stored, old color %s", (legacy, expected) => {
    expect(sanitizeFolderStatusJobs(undefined, legacy)).toEqual(expected);
  });

  it("prefers the stored list over the old color", () => {
    expect(sanitizeFolderStatusJobs(["photo"], "green")).toEqual(["photo"]);
  });

  it("keeps an empty list", () => {
    expect(sanitizeFolderStatusJobs([], "red")).toEqual([]);
  });

  it("drops unknown ids and duplicates and restores the order", () => {
    expect(sanitizeFolderStatusJobs(["geo", "nope", 3, "face", "geo", "semantic"], undefined)).toEqual([
      "semantic",
      "face",
      "geo",
    ]);
  });

  it("treats a string as never stored", () => {
    expect(sanitizeFolderStatusJobs("speech", undefined)).toEqual([...DEFAULT_FOLDER_STATUS_JOBS]);
  });
});

describe("withFolderStatusJob", () => {
  it("turns a job on in the fixed order, also twice", () => {
    const once = withFolderStatusJob(["photo", "geo"], "face", true);
    expect(once).toEqual(["face", "photo", "geo"]);
    expect(withFolderStatusJob(once, "face", true)).toEqual(once);
  });

  it("turns a job off and leaves the given list alone", () => {
    const jobs: readonly FolderStatusJobId[] = Object.freeze(["semantic", "face"] as const);
    expect(withFolderStatusJob(jobs, "face", false)).toEqual(["semantic"]);
    expect(withFolderStatusJob(jobs, "geo", false)).toEqual(["semantic", "face"]);
    expect(jobs).toEqual(["semantic", "face"]);
  });
});
