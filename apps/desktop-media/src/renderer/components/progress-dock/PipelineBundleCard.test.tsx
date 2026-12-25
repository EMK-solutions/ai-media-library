// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { BundleView, JobView, PipelineId } from "../../../shared/pipeline-types";
import { PipelineBundleCard } from "./PipelineBundleCard";

function job(pipelineId: PipelineId, total: number, details: unknown): JobView {
  return {
    jobId: pipelineId,
    pipelineId,
    params: {},
    state: "succeeded",
    error: null,
    startedAt: 1,
    finishedAt: 2,
    progress: { phase: null, processed: total, total, message: null, details, lastUpdatedAt: 1 },
  };
}

function renderEnded(jobs: JobView[]): void {
  const bundle: BundleView = {
    bundleId: "b",
    displayName: "Job",
    state: "succeeded",
    jobs,
    enqueuedAt: 1,
    startedAt: 1,
    finishedAt: 2,
  };
  render(<PipelineBundleCard bundle={bundle} variant="recent" onDismissRecent={vi.fn()} />);
}

const fill = (): Element | null => screen.getByRole("progressbar").firstElementChild;

describe("PipelineBundleCard", () => {
  afterEach(cleanup);

  it("is green with a red count when some files failed", () => {
    renderEnded([job("photo-analysis", 10, { failed: 3 })]);
    expect(fill()).toHaveClass("bg-success");
    expect(screen.getByText("Failed: 3")).toHaveClass("text-destructive");
    expect(screen.getByText("Failed: 3")).toHaveAttribute("data-failed-count");
  });

  it("is red when every file failed", () => {
    renderEnded([job("face-detection", 4, { imageProcessed: 4, imageTotal: 4, failed: 4 })]);
    expect(fill()).toHaveClass("bg-[hsl(var(--destructive-text))]");
    expect(screen.getByText("Failed: 4")).toHaveAttribute("data-failed-count");
  });

  it("shows failed videos also after a model download in the same run", () => {
    renderEnded([job("speech-model-init", 100, null), job("video-speech-to-text", 5, { failed: 2 })]);
    expect(fill()).toHaveClass("bg-success");
    expect(screen.getByText("Failed: 2")).toBeVisible();
  });
});
