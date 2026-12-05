import { describe, expect, it } from "vitest";
import {
  TEXT_EMBEDDING_DTYPE,
  TEXT_EMBEDDING_ONNX_REPO,
  TEXT_MODEL_FILES,
  downloadPercentAcrossFiles,
  formatQwenQuery,
  formatTextModelDownloadMessage,
  textModelFileUrl,
} from "./text-model-manifest";

describe("text embedding model manifest", () => {
  it("uses a local base when the download override is set", () => {
    const previous = process.env.EMK_TEXT_MODEL_DOWNLOAD_BASE;
    process.env.EMK_TEXT_MODEL_DOWNLOAD_BASE = "http://127.0.0.1:9/qwen/";
    try {
      expect(textModelFileUrl("onnx/model_quantized.onnx")).toBe(
        "http://127.0.0.1:9/qwen/onnx/model_quantized.onnx",
      );
    } finally {
      if (previous == null) delete process.env.EMK_TEXT_MODEL_DOWNLOAD_BASE;
      else process.env.EMK_TEXT_MODEL_DOWNLOAD_BASE = previous;
    }
  });

  it("requests the quantized dtype that matches model_quantized.onnx", () => {
    expect(TEXT_EMBEDDING_DTYPE).toBe("q8");
  });

  it("points the large file at the quantized ONNX build", () => {
    const onnx = TEXT_MODEL_FILES.find((file) => file.relativePath.endsWith("model_quantized.onnx"));
    expect(onnx).toBeDefined();
    expect(textModelFileUrl(onnx!.relativePath)).toBe(
      `https://huggingface.co/${TEXT_EMBEDDING_ONNX_REPO}/resolve/main/onnx/model_quantized.onnx`,
    );
  });

  it("moves the bar with the large file, not the tiny config files", () => {
    const afterConfigs = downloadPercentAcrossFiles({
      files: TEXT_MODEL_FILES,
      fileIndex: 3,
      fileFraction: 0,
    });
    const halfwayOnnx = downloadPercentAcrossFiles({
      files: TEXT_MODEL_FILES,
      fileIndex: 3,
      fileFraction: 0.5,
    });
    expect(afterConfigs).toBeLessThan(10);
    expect(halfwayOnnx).toBeGreaterThan(40);
    expect(halfwayOnnx).toBeLessThan(70);
  });

  it("formats byte progress with a known total", () => {
    expect(formatTextModelDownloadMessage(50 * 1024 * 1024, 100 * 1024 * 1024)).toBe(
      "Downloading Qwen3-Embedding-0.6B for text search 50 MB / 100 MB",
    );
  });

  it("puts the instruction on the query only", () => {
    expect(formatQwenQuery("anniversaire")).toContain("Query:anniversaire");
    expect(formatQwenQuery("anniversaire").startsWith("Instruct:")).toBe(true);
  });
});
