import { describe, expect, it } from "vitest";
import { buildSpeechSearchChunks, type SpeechChunkSource } from "./speech-search-chunks";

function source(overrides: Partial<SpeechChunkSource> = {}): SpeechChunkSource {
  return {
    has_speech: true,
    text: "hello there",
    segments: [
      { start_ms: 0, end_ms: 1_000, text: "hello" },
      { start_ms: 1_000, end_ms: 2_000, text: "there" },
    ],
    ...overrides,
  };
}

describe("buildSpeechSearchChunks", () => {
  it("returns nothing when the video has no speech and no summary", () => {
    expect(buildSpeechSearchChunks(source({ has_speech: false, text: "", segments: [] }))).toEqual([]);
  });

  it("keeps a summary row without a timestamp when speech is absent", () => {
    const drafts = buildSpeechSearchChunks(
      source({ has_speech: false, text: "", segments: [], summary: "  Birthday party  " }),
    );
    expect(drafts).toEqual([
      { part: "summary", chunkIndex: 0, startMs: null, endMs: null, text: "Birthday party" },
    ]);
  });

  it("groups short segments into one spoken chunk", () => {
    const drafts = buildSpeechSearchChunks(source());
    expect(drafts).toEqual([
      { part: "chunk", chunkIndex: 0, startMs: 0, endMs: 2_000, text: "hello there" },
    ]);
  });

  it("overlaps the next chunk by the last segment when the window is full", () => {
    const segments = Array.from({ length: 4 }, (_, index) => ({
      start_ms: index * 20_000,
      end_ms: index * 20_000 + 15_000,
      text: `line ${index}`,
    }));
    const drafts = buildSpeechSearchChunks(source({ segments, text: "line 0 line 1 line 2 line 3" }));
    const chunks = drafts.filter((draft) => draft.part === "chunk");
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]?.text).toContain("line 0");
    expect(chunks[1]?.text.startsWith("line")).toBe(true);
    expect(chunks[1]?.startMs).toBeLessThan(chunks[0]!.endMs!);
  });

  it("uses the full text when speech exists but segments are empty", () => {
    const drafts = buildSpeechSearchChunks(source({ segments: [], text: "only the file text" }));
    expect(drafts).toEqual([
      { part: "chunk", chunkIndex: 0, startMs: 0, endMs: null, text: "only the file text" },
    ]);
  });
});
