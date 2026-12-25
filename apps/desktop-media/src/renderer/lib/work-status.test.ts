import { describe, expect, it } from "vitest";
import type { FolderAiPipelineCounts } from "../../shared/ipc";
import {
  failedCountLabel,
  pipelineWorkStatus,
  rollupWorkStatus,
  workStatusFillClass,
  workStatusLabel,
  workStatusTextClass,
  type WorkStatus,
} from "./work-status";

function counts(
  doneCount: number,
  failedCount: number,
  totalImages: number,
  extra: Partial<FolderAiPipelineCounts> = {},
): FolderAiPipelineCounts {
  return { doneCount, failedCount, totalImages, label: "partial", ...extra };
}

describe("pipelineWorkStatus", () => {
  it.each<[string, FolderAiPipelineCounts, WorkStatus]>([
    ["no files", counts(0, 0, 0), "empty"],
    ["no files wins over old counts", counts(3, 1, 0), "empty"],
    ["nothing processed", counts(0, 0, 10), "notStarted"],
    ["nothing processed wins over issues", counts(0, 0, 10, { issueCount: 2 }), "notStarted"],
    ["work left", counts(4, 0, 10), "inProgress"],
    ["one failed file with work left", counts(0, 1, 10), "inProgress"],
    ["work left wins over issues", counts(4, 0, 10, { issueCount: 2 }), "inProgress"],
    ["every file failed", counts(0, 10, 10), "failed"],
    ["every file failed wins over issues", counts(0, 10, 10, { issueCount: 2 }), "failed"],
    ["finished with issues", counts(10, 0, 10, { issueCount: 1 }), "attention"],
    ["speech without search", counts(2, 0, 2, { speechMissingSearchCount: 1 }), "attention"],
    ["all done", counts(10, 0, 10), "done"],
    ["finished, some failed", counts(7, 3, 10), "done"],
    ["more processed than files", counts(9, 3, 10), "done"],
  ])("%s", (_name, pipeline, expected) => {
    expect(pipelineWorkStatus(pipeline)).toBe(expected);
  });
});

describe("rollupWorkStatus", () => {
  it("maps every rollup", () => {
    expect(rollupWorkStatus("empty")).toBe("empty");
    expect(rollupWorkStatus("not_done")).toBe("notStarted");
    expect(rollupWorkStatus("partial")).toBe("inProgress");
    expect(rollupWorkStatus("all_done")).toBe("done");
    expect(rollupWorkStatus("photo_analysis_waiting")).toBe("photoWaiting");
    expect(rollupWorkStatus("failed")).toBe("failed");
  });
});

describe("status words and classes", () => {
  it("has a word for every status", () => {
    expect(workStatusLabel("empty")).toBe("—");
    expect(workStatusLabel("notStarted")).toBe("Not started");
    expect(workStatusLabel("inProgress")).toBe("In progress");
    expect(workStatusLabel("inProgress", { percent: "62%" })).toBe("62%");
    expect(workStatusLabel("attention")).toBe("Needs attention");
    expect(workStatusLabel("failed")).toBe("All failed");
    expect(workStatusLabel("done", { percent: "100%" })).toBe("Done");
  });

  it("uses red only for failed", () => {
    const others: WorkStatus[] = ["empty", "notStarted", "inProgress", "attention", "done"];
    expect(workStatusTextClass("failed")).toBe("text-destructive");
    expect(workStatusFillClass("failed")).toContain("destructive");
    for (const status of others) {
      expect(workStatusTextClass(status)).not.toContain("destructive");
      expect(workStatusFillClass(status)).not.toContain("destructive");
    }
  });
});

describe("failedCountLabel", () => {
  it("names the count and is null without failed files", () => {
    expect(failedCountLabel(0)).toBeNull();
    expect(failedCountLabel(3)).toBe("3 failed");
  });
});
