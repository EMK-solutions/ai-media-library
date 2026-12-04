import { describe, expect, it } from "vitest";
import {
  countdownSeconds,
  etaTargetMs,
  fileCountEtaSeconds,
  readSpeechMediaProgress,
  speechMediaEtaSeconds,
} from "./pipeline-time-estimate";

describe("fileCountEtaSeconds", () => {
  it("uses every finished file in the phase", () => {
    expect(fileCountEtaSeconds(100, 4, 10)).toBe(150);
  });

  it("is hidden before the first file and when the phase is complete", () => {
    expect(fileCountEtaSeconds(100, 0, 10)).toBeNull();
    expect(fileCountEtaSeconds(100, 10, 10)).toBeNull();
  });
});

describe("speechMediaEtaSeconds", () => {
  it("estimates from all processed audio, not from file count", () => {
    expect(
      speechMediaEtaSeconds({
        elapsedSeconds: 120,
        processedMediaSec: 60,
        totalMediaSec: 180,
        currentFileDurationSec: null,
        currentFileProgressPercent: null,
      }),
    ).toBe(240);
  });

  it("counts the current file by whisper percent", () => {
    expect(
      speechMediaEtaSeconds({
        elapsedSeconds: 30,
        processedMediaSec: 0,
        totalMediaSec: 120,
        currentFileDurationSec: 120,
        currentFileProgressPercent: 50,
      }),
    ).toBe(30);
  });

  it("uses elapsed since the rate clock, so model-load time is not in the rate", () => {
    const jobStartedAt = 1_000_000;
    const rateStartedAt = 1_000_000 + 10 * 60 * 1000;
    const now = rateStartedAt + 60_000;
    expect(
      speechMediaEtaSeconds({
        elapsedSeconds: (now - rateStartedAt) / 1000,
        processedMediaSec: 30,
        totalMediaSec: 90,
        currentFileDurationSec: null,
        currentFileProgressPercent: null,
      }),
    ).toBe(120);
    expect(now - jobStartedAt).toBeGreaterThan(now - rateStartedAt);
  });

  it("stays hidden when no audio duration is known yet", () => {
    expect(
      speechMediaEtaSeconds({
        elapsedSeconds: 30,
        processedMediaSec: 0,
        totalMediaSec: 0,
        currentFileDurationSec: null,
        currentFileProgressPercent: null,
      }),
    ).toBeNull();
  });
});

describe("countdownSeconds", () => {
  it("counts down from a snapshot instead of growing while progress is frozen", () => {
    const recomputedLater = fileCountEtaSeconds(110, 1, 4);
    const snapshot = etaTargetMs(1_000, fileCountEtaSeconds(100, 1, 4) ?? 0);
    expect(countdownSeconds(snapshot, 1_000)).toBeCloseTo(300);
    expect(countdownSeconds(snapshot, 11_000)).toBeCloseTo(290);
    expect(recomputedLater).toBeGreaterThan(300);
  });
});

describe("readSpeechMediaProgress", () => {
  it("reads cumulative speech totals and ignores unrelated details", () => {
    expect(readSpeechMediaProgress({ skipped: 2 })).toBeNull();
    expect(
      readSpeechMediaProgress({
        processedMediaSec: 12,
        totalMediaSec: 40,
        currentFileDurationSec: 20,
        currentFileProgressPercent: 25,
        speechRateStartedAt: 50,
      }),
    ).toEqual({
      processedMediaSec: 12,
      totalMediaSec: 40,
      currentFileDurationSec: 20,
      currentFileProgressPercent: 25,
      speechRateStartedAt: 50,
    });
  });
});
