import { describe, expect, it } from "vitest";
import { createSpeechMediaTiming } from "./speech-media-timing";

describe("createSpeechMediaTiming", () => {
  it("sums known durations and holds unknown files out of both totals", () => {
    const timing = createSpeechMediaTiming([60, null, 30]);
    expect(timing.details()).toEqual({ processedMediaSec: 0, totalMediaSec: 90 });

    timing.beginFile(1, 1_000);
    timing.noteProgress(50, 2_000);
    expect(timing.details().processedMediaSec).toBe(0);
    expect(timing.details().totalMediaSec).toBe(90);

    timing.noteDuration(1, 10);
    expect(timing.details().totalMediaSec).toBe(100);
    expect(timing.details().currentFileDurationSec).toBe(10);

    timing.finishCurrent();
    expect(timing.details().processedMediaSec).toBe(10);
    expect(timing.details().totalMediaSec).toBe(100);
    expect(timing.details().currentFileDurationSec).toBeUndefined();
  });

  it("keeps the catalog duration when a later measurement disagrees", () => {
    const timing = createSpeechMediaTiming([60]);
    timing.noteDuration(0, 10);
    expect(timing.details().totalMediaSec).toBe(60);
  });

  it("starts the rate clock at the first partial progress, not at model load", () => {
    const timing = createSpeechMediaTiming([120]);
    timing.beginFile(0, 500);
    timing.noteProgress(20, 5_000);
    expect(timing.details().speechRateStartedAt).toBe(5_000);
    timing.noteProgress(40, 9_000);
    expect(timing.details().speechRateStartedAt).toBe(5_000);
  });

  it("counts a file that only reports 100% from when that file started", () => {
    const timing = createSpeechMediaTiming([30]);
    timing.beginFile(0, 500);
    timing.noteProgress(100, 8_000);
    timing.finishCurrent();
    expect(timing.details().speechRateStartedAt).toBe(500);
    expect(timing.details().processedMediaSec).toBe(30);
  });

  it("adds a finished file once, including a failure after its duration is known", () => {
    const timing = createSpeechMediaTiming([40]);
    timing.beginFile(0, 100);
    timing.noteProgress(25, 200);
    timing.finishCurrent();
    timing.finishCurrent();
    expect(timing.details().processedMediaSec).toBe(40);
  });
});
