import fs from "node:fs/promises";
import path from "node:path";
import type { SpeechModelFiles } from "./speech-model-paths";

/** Removes the speech weights stored under the app model folder. Leaves an external override in place. */
export async function deleteSpeechModelLocalCopy(files: SpeechModelFiles): Promise<void> {
  await Promise.all(
    [files.binaryPath, files.modelPath, files.vadPath].map((filePath) => removeInside(files.rootDir, filePath)),
  );
}

/** Removes one downloaded text-embedding model directory. */
export async function deleteTextEmbeddingModelDir(modelDir: string): Promise<void> {
  await fs.rm(modelDir, { recursive: true, force: true });
}

async function removeInside(rootDir: string, filePath: string): Promise<void> {
  const root = path.resolve(rootDir);
  const target = path.resolve(filePath);
  const inside = target === root || target.startsWith(root + path.sep);
  if (!inside) return;
  await fs.rm(target, { force: true });
}
