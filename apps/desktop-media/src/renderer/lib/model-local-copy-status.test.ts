import { describe, expect, it } from "vitest";
import { modelLocalCopyStatusLine } from "./model-local-copy-status";

describe("modelLocalCopyStatusLine", () => {
  it("names a model that is already stored", () => {
    expect(modelLocalCopyStatusLine("Whisper large-v3-turbo", true)).toBe(
      "Whisper large-v3-turbo is on this computer.",
    );
  });

  it("names a missing model and points the first download at Play", () => {
    expect(modelLocalCopyStatusLine("Qwen3-Embedding-0.6B", false)).toContain("Qwen3-Embedding-0.6B is not downloaded yet");
    expect(modelLocalCopyStatusLine("Qwen3-Embedding-0.6B", false)).toContain("Play");
  });
});
