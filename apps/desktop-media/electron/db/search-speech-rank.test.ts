import { describe, expect, it } from "vitest";
import {
  mergeSpeechOrder,
  queryTokenInTranscript,
  resolveSpeechDisplay,
  transcriptSnippet,
} from "./search-speech-rank";

describe("queryTokenInTranscript", () => {
  it("matches a spoken word and ignores caption-only text", () => {
    expect(queryTokenInTranscript("birthday", "happy birthday to you")).toBe(true);
    expect(queryTokenInTranscript("birthday", "a white dress near a piano")).toBe(false);
  });

  it("matches Cyrillic text", () => {
    expect(queryTokenInTranscript("день рождения", "сегодня день рождения")).toBe(true);
  });
});

describe("mergeSpeechOrder", () => {
  it("keeps the better of the semantic rank and the exact-word rank", () => {
    expect(mergeSpeechOrder(["a", "b"], ["b", "c"])).toEqual(["b", "a", "c"]);
  });

  it("appends an exact-word hit that semantic search missed", () => {
    expect(mergeSpeechOrder(["a"], ["z"])).toEqual(["a", "z"]);
  });
});

describe("resolveSpeechDisplay", () => {
  it("keeps an exact spoken word visible when the chunk score is below the description floor", () => {
    const shown = resolveSpeechDisplay(
      "вперёд",
      { similarity: 0.22, snippet: "длинный кусок про другое", startMs: 4_000, match: "semantic" },
      "…Денис, вперёд!",
    );
    expect(shown.match).toBe("keyword");
    expect(shown.similarity).toBe(0.22);
    expect(shown.snippet).toBe("…Денис, вперёд!");
    expect(shown.startMs).toBeNull();
  });

  it("keeps the chunk time when that chunk contains the spoken word", () => {
    const shown = resolveSpeechDisplay(
      "вперёд",
      { similarity: 0.71, snippet: "Денис, вперёд", startMs: 1_200, match: "semantic" },
      "По прыжкам, Денис, вперёд!",
    );
    expect(shown.match).toBe("keyword");
    expect(shown.startMs).toBe(1_200);
  });
});

describe("transcriptSnippet", () => {
  it("centers the snippet on the matching word", () => {
    const text = `${"word ".repeat(40)}birthday party${" word".repeat(40)}`;
    const snippet = transcriptSnippet(text, "birthday", 12);
    expect(snippet).toContain("birthday");
    expect(snippet.startsWith("…")).toBe(true);
  });
});
