import { describe, expect, it } from "vitest";
import { queueCardPrimaryPercent, runningQueueProgressPercent } from "./running-queue-progress-percent";

describe("runningQueueProgressPercent", () => {
  it("keeps a running empty job as a small sliver and leaves a partial ratio unchanged", () => {
    expect(
      runningQueueProgressPercent({ state: "running", processed: 0, total: 8, minimumVisible: true }),
    ).toBe(2);
    expect(
      runningQueueProgressPercent({ state: "running", processed: 4, total: 8, minimumVisible: true }),
    ).toBe(50);
  });

  it("caps a running job at 99 when the count is already complete", () => {
    expect(
      runningQueueProgressPercent({ state: "running", processed: 8, total: 8, minimumVisible: true }),
    ).toBe(99);
    expect(
      runningQueueProgressPercent({ state: "running", processed: 9, total: 8, minimumVisible: true }),
    ).toBe(99);
    expect(
      runningQueueProgressPercent({ state: "succeeded", processed: 8, total: 8, minimumVisible: false }),
    ).toBe(100);
  });

  it("does not treat a missing total as complete while running", () => {
    expect(
      runningQueueProgressPercent({ state: "running", processed: 3, total: 0, minimumVisible: true }),
    ).toBe(2);
    expect(
      runningQueueProgressPercent({ state: "running", processed: 3, total: null, minimumVisible: false }),
    ).toBe(0);
  });
});

describe("queueCardPrimaryPercent", () => {
  it("shows 100 only on a finished card", () => {
    expect(
      queueCardPrimaryPercent({
        variant: "recent",
        bundleState: "succeeded",
        jobState: "succeeded",
        processed: 8,
        total: 8,
      }),
    ).toBe(100);
    expect(
      queueCardPrimaryPercent({
        variant: "running",
        bundleState: "running",
        jobState: "running",
        processed: 8,
        total: 8,
      }),
    ).toBe(99);
    expect(
      queueCardPrimaryPercent({
        variant: "queued",
        bundleState: "queued",
        jobState: "pending",
        processed: 0,
        total: 8,
      }),
    ).toBe(0);
  });
});
