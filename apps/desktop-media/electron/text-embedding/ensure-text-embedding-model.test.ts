import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ensureTextEmbeddingModel, textEmbeddingModelReady } from "./ensure-text-embedding-model";

const previousStub = process.env.EMK_E2E_TEXT_EMBED_STUB;

afterEach(() => {
  if (previousStub === undefined) delete process.env.EMK_E2E_TEXT_EMBED_STUB;
  else process.env.EMK_E2E_TEXT_EMBED_STUB = previousStub;
});

describe("ensureTextEmbeddingModel", () => {
  it("reports downloading then ready and writes the stub files", async () => {
    process.env.EMK_E2E_TEXT_EMBED_STUB = "1";
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "emk-text-model-"));
    const phases: string[] = [];
    try {
      await ensureTextEmbeddingModel({
        rootDir,
        onProgress: (progress) => phases.push(progress.phase),
      });
      expect(phases).toContain("downloading");
      expect(phases.at(-1)).toBe("ready");
      expect(textEmbeddingModelReady(rootDir)).toBe(true);
      const onnx = await fs.readFile(path.join(rootDir, "onnx", "model_quantized.onnx"), "utf8");
      expect(onnx).toBe("stub");
    } finally {
      await fs.rm(rootDir, { recursive: true, force: true });
    }
  });

  it("skips the download when the files are already present", async () => {
    process.env.EMK_E2E_TEXT_EMBED_STUB = "1";
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "emk-text-model-"));
    const phases: string[] = [];
    try {
      await ensureTextEmbeddingModel({ rootDir });
      await ensureTextEmbeddingModel({
        rootDir,
        onProgress: (progress) => phases.push(progress.phase),
      });
      expect(phases).toContain("loading-cache");
      expect(phases).not.toContain("downloading");
    } finally {
      await fs.rm(rootDir, { recursive: true, force: true });
    }
  });
});
