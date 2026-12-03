import { describe, expect, it } from "vitest";
import { speechCoverageMetricItems } from "./speech-coverage-items";

describe("speechCoverageMetricItems", () => {
  it("hides language lines until at least one video was transcribed", () => {
    expect(
      speechCoverageMetricItems({
        doneCount: 0,
        failedCount: 2,
        totalImages: 4,
        label: "not_done",
        videosWithoutVoiceCount: 0,
        languageCount: 2,
        topLanguages: [{ code: "en", count: 2 }],
      }),
    ).toEqual([]);
  });

  it("shows a zero language count when transcribed videos have no detected language", () => {
    expect(
      speechCoverageMetricItems({
        doneCount: 3,
        failedCount: 0,
        totalImages: 3,
        label: "done",
        videosWithoutVoiceCount: 0,
        languageCount: 0,
        topLanguages: [],
      }),
    ).toEqual([
      { label: "Without voice", value: "0" },
      { label: "Languages", value: "0" },
    ]);
  });

  it("shows the language count and the top three names", () => {
    expect(
      speechCoverageMetricItems({
        doneCount: 8,
        failedCount: 1,
        totalImages: 10,
        label: "partial",
        videosWithoutVoiceCount: 2,
        languageCount: 4,
        topLanguages: [
          { code: "en", count: 12 },
          { code: "fr", count: 4 },
          { code: "de", count: 1 },
          { code: "ru", count: 1 },
        ],
      }),
    ).toEqual([
      { label: "Without voice", value: "2" },
      { label: "Languages", value: "4" },
      { label: "Top languages", value: "English 12, French 4, German 1" },
    ]);
  });
});