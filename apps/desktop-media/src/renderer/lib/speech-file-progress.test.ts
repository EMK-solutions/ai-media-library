import { describe, expect, it } from "vitest";
import { speechCurrentFileLine } from "./speech-file-progress";

describe("speechCurrentFileLine", () => {
  it("shows transcription percent as the first step", () => {
    expect(speechCurrentFileLine("clip.mp4", { speechStep: "transcribe", currentFileProgressPercent: 40 })).toBe(
      "Transcribing: clip.mp4 (40%)",
    );
  });

  it("shows search embedding chunks as the second step", () => {
    expect(speechCurrentFileLine("clip.mp4", { speechStep: "embed-loading" })).toBe(
      "Embedding for search: clip.mp4 (loading model)",
    );
    expect(
      speechCurrentFileLine("clip.mp4", { speechStep: "embed", embedChunkIndex: 2, embedChunkTotal: 8 }),
    ).toBe("Embedding for search: clip.mp4 (2/8)");
  });

  it("leaves other pipelines on the generic file line", () => {
    expect(speechCurrentFileLine("photo.jpg", null)).toBeNull();
  });
});
