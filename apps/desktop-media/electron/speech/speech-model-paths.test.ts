import { afterEach, describe, expect, it } from "vitest";
import { speechModelDownloadUrl, speechVadDownloadUrl } from "./speech-model-paths";

describe("speech model download urls", () => {
  const previousModel = process.env.EMK_SPEECH_MODEL_URL;
  const previousVad = process.env.EMK_SPEECH_VAD_URL;

  afterEach(() => {
    if (previousModel == null) delete process.env.EMK_SPEECH_MODEL_URL;
    else process.env.EMK_SPEECH_MODEL_URL = previousModel;
    if (previousVad == null) delete process.env.EMK_SPEECH_VAD_URL;
    else process.env.EMK_SPEECH_VAD_URL = previousVad;
  });

  it("keeps the public Hugging Face urls", () => {
    delete process.env.EMK_SPEECH_MODEL_URL;
    delete process.env.EMK_SPEECH_VAD_URL;
    expect(speechModelDownloadUrl()).toContain("huggingface.co");
    expect(speechVadDownloadUrl()).toContain("ggml-silero");
  });

  it("uses an override when a test server is configured", () => {
    process.env.EMK_SPEECH_MODEL_URL = "http://127.0.0.1:9/whisper-model.bin";
    process.env.EMK_SPEECH_VAD_URL = "http://127.0.0.1:9/whisper-vad.bin";
    expect(speechModelDownloadUrl()).toBe("http://127.0.0.1:9/whisper-model.bin");
    expect(speechVadDownloadUrl()).toBe("http://127.0.0.1:9/whisper-vad.bin");
  });
});
