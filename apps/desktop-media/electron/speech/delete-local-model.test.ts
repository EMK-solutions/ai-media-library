import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { deleteSpeechModelLocalCopy, deleteTextEmbeddingModelDir } from "./delete-local-model";
import type { SpeechModelFiles } from "./speech-model-paths";

const roots: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "emk-model-delete-"));
  roots.push(dir);
  return dir;
}

describe("delete local AI models", () => {
  afterEach(async () => {
    await Promise.all(roots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
  });

  it("removes speech files inside the model folder and keeps an external binary", async () => {
    const root = await tempDir();
    const outside = path.join(await tempDir(), "whisper-cli.exe");
    await fs.writeFile(outside, "keep");
    const files: SpeechModelFiles = {
      rootDir: root,
      binaryPath: outside,
      modelPath: path.join(root, "model.bin"),
      vadPath: path.join(root, "vad.bin"),
    };
    await fs.writeFile(files.modelPath, "model");
    await fs.writeFile(files.vadPath, "vad");
    await deleteSpeechModelLocalCopy(files);
    await expect(fs.stat(outside)).resolves.toBeTruthy();
    await expect(fs.stat(files.modelPath)).rejects.toThrow();
    await expect(fs.stat(files.vadPath)).rejects.toThrow();
  });

  it("removes a text embedding model directory", async () => {
    const root = await tempDir();
    const modelDir = path.join(root, "Qwen3-Embedding");
    await fs.mkdir(path.join(modelDir, "onnx"), { recursive: true });
    await fs.writeFile(path.join(modelDir, "onnx", "model.onnx"), "weights");
    await deleteTextEmbeddingModelDir(modelDir);
    await expect(fs.stat(modelDir)).rejects.toThrow();
  });
});