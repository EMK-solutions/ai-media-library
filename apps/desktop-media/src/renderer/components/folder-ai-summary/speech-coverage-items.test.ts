import { describe, expect, it } from "vitest";
import { speechWithoutVoiceItems } from "./speech-coverage-items";

describe("speechWithoutVoiceItems", () => {
  it("hides the line until at least one video was transcribed", () => {
    expect(
      speechWithoutVoiceItems({
        doneCount: 0,
        failedCount: 2,
        totalImages: 4,
        label: "not_done",
        videosWithoutVoiceCount: 0,
      }),
    ).toEqual([]);
  });

  it("shows a zero count when every transcribed video had speech", () => {
    expect(
      speechWithoutVoiceItems({
        doneCount: 3,
        failedCount: 0,
        totalImages: 3,
        label: "done",
        videosWithoutVoiceCount: 0,
      }),
    ).toEqual([{ label: "Without voice", value: "0" }]);
  });

  it("shows the number of successful videos with no transcript", () => {
    expect(
      speechWithoutVoiceItems({
        doneCount: 4,
        failedCount: 1,
        totalImages: 6,
        label: "partial",
        videosWithoutVoiceCount: 2,
      }),
    ).toEqual([{ label: "Without voice", value: "2" }]);
  });
});
