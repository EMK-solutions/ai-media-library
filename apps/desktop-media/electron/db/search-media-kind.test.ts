import { describe, expect, it } from "vitest";
import { mergeDescriptionRows, searchListsForKind } from "./search-media-kind";

describe("searchListsForKind", () => {
  it("limits videos to speech and photos to vision and description", () => {
    expect(searchListsForKind("video", "hybrid")).toEqual({
      vision: false,
      description: false,
      speech: true,
    });
    expect(searchListsForKind("image", "hybrid")).toEqual({
      vision: true,
      description: true,
      speech: false,
    });
  });

  it("drops speech when the experimental mode is vision only", () => {
    expect(searchListsForKind("all", "vlm-only").speech).toBe(false);
    expect(searchListsForKind("all", "description-only").vision).toBe(false);
  });
});

describe("mergeDescriptionRows", () => {
  it("keeps the multilingual score when both models matched the same photo", () => {
    const merged = mergeDescriptionRows(
      [{ mediaItemId: "a", score: 0.2 }, { mediaItemId: "b", score: 0.9 }],
      [{ mediaItemId: "a", score: 0.8 }],
    );
    expect(merged.map((row) => [row.mediaItemId, row.score])).toEqual([
      ["b", 0.9],
      ["a", 0.8],
    ]);
  });
});
