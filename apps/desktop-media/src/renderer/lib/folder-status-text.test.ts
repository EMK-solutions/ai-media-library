import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOLDER_STATUS_JOBS,
  type FolderStatusJobId,
  type FolderStatusProgress,
  type JobProgress,
} from "../../shared/folder-status";
import { folderStatusLines } from "./folder-status-text";

const progress = (done: number, failed: number, total: number): JobProgress => ({ done, failed, total });
const DONE = progress(148, 0, 148);

function lines(
  folderProgress: FolderStatusProgress | undefined,
  jobs: readonly FolderStatusJobId[] = DEFAULT_FOLDER_STATUS_JOBS,
  running = false,
  unavailable = false,
): string[] {
  return folderStatusLines({ running, progress: folderProgress, jobs, unavailable });
}

describe("folderStatusLines", () => {
  it("names each open job in the fixed order", () => {
    expect(lines({ semantic: progress(0, 0, 148), face: progress(0, 0, 150), photo: progress(0, 0, 148) })).toEqual([
      "Not started",
      "AI search index: 0 of 148",
      "Face detection: 0 of 150",
      "Image analysis: 0 of 148",
    ]);
  });

  it("leaves out finished jobs", () => {
    expect(lines({ semantic: DONE, face: DONE, photo: progress(40, 0, 148) })).toEqual([
      "In progress",
      "Image analysis: 40 of 148",
    ]);
    expect(lines({ semantic: DONE, face: DONE, photo: DONE })).toEqual(["Done"]);
  });

  it("names failed files of open and of finished jobs", () => {
    expect(lines({ semantic: progress(145, 3, 148), face: DONE, photo: progress(40, 3, 148) })).toEqual([
      "In progress",
      "AI search index: 3 failed",
      "Image analysis: 40 of 148, 3 failed",
    ]);
    expect(lines({ semantic: DONE, face: DONE, photo: progress(145, 3, 148) })).toEqual([
      "Done",
      "Image analysis: 3 failed",
    ]);
    expect(lines({ photo: progress(0, 148, 148) }, ["photo"])).toEqual(["All failed", "Image analysis: 148 failed"]);
  });

  it("has no line for a job that does not apply", () => {
    expect(lines({ photo: progress(1, 0, 2), speech: progress(0, 0, 0) }, ["photo", "speech"])).toEqual([
      "In progress",
      "Image analysis: 1 of 2",
    ]);
    expect(lines({ speech: progress(0, 0, 0) }, ["speech"])).toEqual(["No scanned files for the selected jobs"]);
  });

  it("groups large numbers", () => {
    expect(lines({ photo: progress(1234, 1000, 56789) }, ["photo"])[1]).toBe(
      "Image analysis: 1 234 of 56 789, 1 000 failed",
    );
  });

  it("says that a job runs, with and without open jobs", () => {
    expect(lines({ photo: progress(40, 0, 148) }, ["photo"], true)).toEqual(["Running", "Image analysis: 40 of 148"]);
    expect(lines({ photo: DONE }, ["photo"], true)).toEqual(["Running"]);
    expect(lines(undefined, ["photo"], true)).toEqual(["Running"]);
  });

  it("says that the counts load", () => {
    expect(lines(undefined)).toEqual(["Loading status"]);
  });

  it("says that the counts could not be read, only for a folder without them", () => {
    expect(lines(undefined, ["photo"], false, true)).toEqual(["Status not available"]);
    expect(lines({ photo: DONE }, ["photo"], false, true)).toEqual(["Done"]);
    expect(lines(undefined, ["photo"], true, true)).toEqual(["Running"]);
  });

  it("says nothing without selected jobs, unless a job runs", () => {
    expect(lines({ photo: DONE }, [])).toEqual([]);
    expect(lines(undefined, [], true)).toEqual(["Running"]);
  });
});
