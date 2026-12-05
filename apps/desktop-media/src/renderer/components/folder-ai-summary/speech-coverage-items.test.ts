import { describe, expect, it } from "vitest";
import {
  missingSearchLineTone,
  speechCoverageMetricItems,
  speechMissingSearchItem,
  speechSearchIndexPipeline,
  speechTopLanguageItems,
} from "./speech-coverage-items";

const base = {
  doneCount: 4,
  failedCount: 0,
  totalImages: 4,
  label: "partial" as const,
  videosWithoutVoiceCount: 1,
  speechMissingSearchCount: 0,
  languageCount: 1,
  topLanguages: [] as Array<{ code: string; count: number }>,
};

describe("speechCoverageMetricItems", () => {
  it("hides language lines until at least one video was transcribed", () => {
    expect(
      speechCoverageMetricItems({
        ...base,
        doneCount: 0,
        failedCount: 2,
        label: "not_done",
        videosWithoutVoiceCount: 0,
        languageCount: 2,
        topLanguages: [{ code: "en", count: 2 }],
      }),
    ).toEqual([]);
  });

  it("keeps with voice and languages in the summary", () => {
    expect(
      speechCoverageMetricItems({
        ...base,
        doneCount: 3,
        totalImages: 3,
        label: "done",
        videosWithoutVoiceCount: 0,
        languageCount: 0,
      }),
    ).toEqual([
      { label: "With voice", value: "3" },
      { label: "Languages", value: "0" },
    ]);
  });

  it("shows without voice only in details", () => {
    const pipeline = {
      ...base,
      doneCount: 8,
      failedCount: 1,
      totalImages: 10,
      videosWithoutVoiceCount: 2,
      languageCount: 4,
      topLanguages: [{ code: "en", count: 6 }],
    };
    expect(speechCoverageMetricItems(pipeline, "summary").map((item) => item.label)).toEqual([
      "With voice",
      "Languages",
    ]);
    expect(speechCoverageMetricItems(pipeline, "details")).toEqual([
      { label: "With voice", value: "6" },
      { label: "Without voice", value: "2" },
      { label: "Languages", value: "4" },
    ]);
  });
});

describe("speechTopLanguageItems", () => {
  it("lists the top five languages as a share of videos that have a language", () => {
    expect(
      speechTopLanguageItems({
        ...base,
        doneCount: 20,
        totalImages: 20,
        videosWithoutVoiceCount: 1,
        topLanguages: [
          { code: "en", count: 10 },
          { code: "fr", count: 4 },
          { code: "de", count: 2 },
          { code: "ru", count: 2 },
          { code: "es", count: 1 },
          { code: "it", count: 1 },
        ],
      }),
    ).toEqual([
      { label: "English", value: "10 (50%)" },
      { label: "French", value: "4 (20%)" },
      { label: "German", value: "2 (10%)" },
      { label: "Russian", value: "2 (10%)" },
      { label: "Spanish", value: "1 (5%)" },
    ]);
  });

  it("stays within 100% when the with-voice line is smaller than the language counts", () => {
    expect(
      speechTopLanguageItems({
        ...base,
        doneCount: 8,
        videosWithoutVoiceCount: 6,
        topLanguages: [
          { code: "en", count: 8 },
          { code: "tr", count: 1 },
        ],
      }),
    ).toEqual([
      { label: "English", value: "8 (88%)" },
      { label: "Turkish", value: "1 (11%)" },
    ]);
  });

  it("returns nothing when no video has a language", () => {
    expect(speechTopLanguageItems({ ...base, topLanguages: [] })).toEqual([]);
  });

  it("drops a language under 10% that is under half the language above it", () => {
    expect(
      speechTopLanguageItems({
        ...base,
        topLanguages: [
          { code: "en", count: 70 },
          { code: "ru", count: 22 },
          { code: "fr", count: 6 },
          { code: "tr", count: 1 },
        ],
      }).map((item) => item.label),
    ).toEqual(["English", "Russian"]);
  });
});

describe("speechSearchIndexPipeline", () => {
  it("compares indexed voiced videos with videos that have voice", () => {
    expect(
      speechSearchIndexPipeline({
        ...base,
        doneCount: 10,
        videosWithoutVoiceCount: 2,
        speechMissingSearchCount: 3,
      }),
    ).toEqual({ doneCount: 5, failedCount: 0, totalImages: 8, label: "partial" });
  });

  it("is not done when no voiced video is in search", () => {
    expect(
      speechSearchIndexPipeline({ ...base, doneCount: 4, videosWithoutVoiceCount: 0, speechMissingSearchCount: 4 }).label,
    ).toBe("not_done");
  });

  it("is empty when no video has voice", () => {
    expect(speechSearchIndexPipeline({ ...base, doneCount: 4, videosWithoutVoiceCount: 4 }).label).toBe("empty");
  });
});

describe("speechMissingSearchItem", () => {
  it("hides the line when every spoken video is already in search", () => {
    expect(speechMissingSearchItem(base)).toBeNull();
  });

  it("is red when every voiced video is missing and amber when some are indexed", () => {
    expect(missingSearchLineTone(1, 3)).toBe("amber");
    expect(missingSearchLineTone(3, 3)).toBe("red");
    expect(speechMissingSearchItem({ ...base, speechMissingSearchCount: 3 })).toMatchObject({
      label: "Missing from search",
      value: "3",
      labelClassName: "text-destructive",
    });
    expect(speechMissingSearchItem({ ...base, speechMissingSearchCount: 1 })?.labelClassName).toBe("text-warning");
  });
});
