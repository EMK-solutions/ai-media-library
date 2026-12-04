import { describe, expect, it } from "vitest";
import type { JobView, PipelineId } from "../../shared/pipeline-types";
import { buildPipelineTimingLines, modelLoadingCopy } from "./pipeline-progress-copy";

function jobView(overrides: {
  pipelineId: PipelineId;
  details?: unknown;
}): JobView {
  return {
    jobId: "job-1",
    pipelineId: overrides.pipelineId,
    state: "running",
    params: {},
    progress: {
      phase: null,
      processed: 0,
      total: 4,
      message: null,
      details: overrides.details ?? null,
      lastUpdatedAt: 1,
    },
    error: null,
    startedAt: 1,
    finishedAt: null,
  };
}

describe("buildPipelineTimingLines", () => {
  it("puts running time and time left on separate rows", () => {
    expect(
      buildPipelineTimingLines({
        runningText: "14min",
        timeLeftText: "2h5min",
      }),
    ).toEqual({
      runningLine: "Running: 14min",
      timeLeftLine: "Time left: 2h5min",
    });
  });

  it("omits a row when that value is missing", () => {
    expect(
      buildPipelineTimingLines({
        runningText: "1min",
        timeLeftText: null,
      }),
    ).toEqual({
      runningLine: "Running: 1min",
      timeLeftLine: null,
    });
  });
});

describe("modelLoadingCopy", () => {
  it("shows a slow-load hint for a heavy speech model and hides it for a light model", () => {
    expect(
      modelLoadingCopy(
        jobView({
          pipelineId: "video-speech-to-text",
          details: { loadingModel: "large-v3-turbo-q5_0", loadingModelSlow: true },
        }),
      ),
    ).toEqual({
      title: "Loading speech model large-v3-turbo-q5_0",
      hint: "It may take about a minute",
    });
    expect(
      modelLoadingCopy(
        jobView({
          pipelineId: "image-rotation-precheck",
          details: { loadingModel: "orientation-small" },
        }),
      ),
    ).toEqual({
      title: "Loading orientation-small",
      hint: null,
    });
  });

  it("returns null once the pipeline clears loadingModel", () => {
    expect(modelLoadingCopy(jobView({ pipelineId: "photo-analysis", details: { model: "llava" } }))).toBeNull();
  });
});
