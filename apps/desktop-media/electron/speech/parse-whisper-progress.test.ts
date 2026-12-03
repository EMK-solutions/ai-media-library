import { describe, expect, it } from "vitest";
import { takeWhisperProgress, whisperProgressPercent } from "./parse-whisper-progress";

describe("whisperProgressPercent", () => {
  it("reads the latest percent from a whisper-cli progress line", () => {
    expect(whisperProgressPercent("whisper_print_progress_callback: progress =  50%")).toBe(50);
    expect(
      whisperProgressPercent("progress =  5%\nprogress = 15%\n"),
    ).toBe(15);
  });

  it("returns null when the fragment has no progress", () => {
    expect(whisperProgressPercent("")).toBeNull();
    expect(whisperProgressPercent("error: model file not found")).toBeNull();
  });

  it("clamps a percent above 100", () => {
    expect(whisperProgressPercent("progress = 140%")).toBe(100);
  });
});

describe("takeWhisperProgress", () => {
  it("keeps an unfinished line and reports the last complete percent", () => {
    const first = takeWhisperProgress("progress = 10%\nprogress = 2");
    expect(first).toEqual({ pending: "progress = 2", percent: 10 });
    const second = takeWhisperProgress(`${first.pending}0%\n`);
    expect(second).toEqual({ pending: "", percent: 20 });
  });
});
