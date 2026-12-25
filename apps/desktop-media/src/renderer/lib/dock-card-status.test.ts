import { describe, expect, it } from "vitest";
import type { BundleState, BundleView, JobView, PipelineId } from "../../shared/pipeline-types";
import { bundleWorkStatus, dockCardStatus } from "./dock-card-status";

describe("dockCardStatus", () => {
  const ended = { running: false, jobError: null, stoppedEarly: false };
  it.each([
    ["running", { ...ended, running: true, stoppedEarly: true }, "inProgress"],
    ["running after an earlier error", { ...ended, running: true, jobError: "x" }, "inProgress"],
    ["running, and every file failed so far", { ...ended, running: true, files: { failed: 3, total: 3 } }, "inProgress"],
    ["the job itself failed", { ...ended, jobError: "No memory", files: { failed: 0, total: 5 } }, "failed"],
    ["every file failed", { ...ended, files: { failed: 5, total: 5 } }, "failed"],
    ["some files failed", { ...ended, files: { failed: 1, total: 5 } }, "done"],
    ["no files", { ...ended, files: { failed: 0, total: 0 } }, "done"],
    ["stopped early with a failed file", { ...ended, stoppedEarly: true, files: { failed: 1, total: 5 } }, "attention"],
    ["finished", ended, "done"],
  ] as const)("%s", (_name, card, expected) => {
    expect(dockCardStatus(card)).toBe(expected);
  });
});

function job(pipelineId: PipelineId, total: number, failed?: number): JobView {
  return {
    jobId: pipelineId,
    pipelineId,
    params: {},
    state: "succeeded",
    error: null,
    startedAt: 1,
    finishedAt: 2,
    progress: {
      phase: null,
      processed: total,
      total,
      message: null,
      details: failed === undefined ? null : { failed },
      lastUpdatedAt: 1,
    },
  };
}

function bundle(state: BundleState, jobs: JobView[]): BundleView {
  return { bundleId: "b", displayName: "Job", state, jobs, enqueuedAt: 1, startedAt: 1, finishedAt: 2 };
}

describe("bundleWorkStatus", () => {
  it.each<[BundleState, string]>([
    ["queued", "notStarted"],
    ["running", "inProgress"],
    ["succeeded", "done"],
    ["failed", "failed"],
    ["cancelled", "attention"],
    ["partial", "attention"],
  ])("maps %s to %s", (state, expected) => {
    expect(bundleWorkStatus(bundle(state, [job("photo-analysis", 10, 1)]))).toBe(expected);
  });

  it("is red when a succeeded job could not process any file", () => {
    expect(bundleWorkStatus(bundle("succeeded", [job("photo-analysis", 10, 10)]))).toBe("failed");
  });

  it("leaves out the percent of a model download", () => {
    const download = job("speech-model-init", 100);
    expect(bundleWorkStatus(bundle("succeeded", [download, job("video-speech-to-text", 2, 2)]))).toBe("failed");
    expect(bundleWorkStatus(bundle("succeeded", [download, job("video-speech-to-text", 2, 1)]))).toBe("done");
  });

  it("stays green for a job without files", () => {
    expect(bundleWorkStatus(bundle("succeeded", [job("semantic-index", 0, 0)]))).toBe("done");
  });
});
