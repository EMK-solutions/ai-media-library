import { describe, expect, it } from "vitest";
import { pipelineStepLabel } from "./pipeline-step-label";

describe("pipelineStepLabel", () => {
  it("names the speech download and transcription steps", () => {
    expect(pipelineStepLabel("text-embedding-model-init")).toBe("Text embedding for search");
    expect(pipelineStepLabel("video-speech-to-text")).toBe("Video speech to text");
    expect(pipelineStepLabel("speech-model-init")).toBe("Video speech model");
  });

  it("leaves an unknown pipeline id unchanged", () => {
    expect(pipelineStepLabel("photo-analysis")).toBe("photo-analysis");
  });
});