import fs from "node:fs";
import path from "node:path";
import { downloadToFile } from "./download-to-file";
import {
  TEXT_MODEL_FILES,
  downloadPercentAcrossFiles,
  formatTextModelDownloadMessage,
  textModelFileUrl,
} from "./text-model-manifest";

export type TextModelPhase = "downloading" | "loading-cache" | "ready";

export interface TextModelProgress {
  phase: TextModelPhase;
  percent: number;
  message: string;
}

export function isTextEmbedStubbed(): boolean {
  return process.env.EMK_E2E_TEXT_EMBED_STUB === "1";
}

export function textEmbeddingModelReady(rootDir: string): boolean {
  return TEXT_MODEL_FILES.every((file) => fileReady(path.join(rootDir, file.relativePath)));
}

let inFlight: Promise<void> | null = null;

export async function ensureTextEmbeddingModel(options: {
  rootDir: string;
  forceRefresh?: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: TextModelProgress) => void;
}): Promise<void> {
  const report = options.onProgress ?? (() => undefined);
  if (textEmbeddingModelReady(options.rootDir) && options.forceRefresh !== true) {
    report({ phase: "loading-cache", percent: 100, message: "Using local text search model" });
    report({ phase: "ready", percent: 100, message: "Text search model ready" });
    return;
  }
  if (inFlight && options.forceRefresh !== true) {
    await inFlight;
    if (textEmbeddingModelReady(options.rootDir)) {
      report({ phase: "ready", percent: 100, message: "Text search model ready" });
      return;
    }
  }
  const run = downloadModel(options);
  inFlight = run;
  try {
    await run;
  } finally {
    if (inFlight === run) inFlight = null;
  }
}

async function downloadModel(options: {
  rootDir: string;
  forceRefresh?: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: TextModelProgress) => void;
}): Promise<void> {
  const report = options.onProgress ?? (() => undefined);
  await fs.promises.mkdir(options.rootDir, { recursive: true });
  if (isTextEmbedStubbed()) {
    report({ phase: "downloading", percent: 30, message: "Downloading Qwen3-Embedding-0.6B for text search" });
    await writeStubFiles(options.rootDir);
    report({ phase: "ready", percent: 100, message: "Text search model ready" });
    return;
  }
  if (options.forceRefresh === true) {
    await Promise.all(
      TEXT_MODEL_FILES.map((file) => fs.promises.rm(path.join(options.rootDir, file.relativePath), { force: true })),
    );
  }
  report({ phase: "downloading", percent: 1, message: "Downloading Qwen3-Embedding-0.6B for text search" });
  for (let index = 0; index < TEXT_MODEL_FILES.length; index += 1) {
    const file = TEXT_MODEL_FILES[index]!;
    const destination = path.join(options.rootDir, file.relativePath);
    if (fileReady(destination)) {
      report({
        phase: "downloading",
        percent: downloadPercentAcrossFiles({ files: TEXT_MODEL_FILES, fileIndex: index, fileFraction: 1 }),
        message: "Downloading Qwen3-Embedding-0.6B for text search",
      });
      continue;
    }
    await downloadToFile({
      url: textModelFileUrl(file.relativePath),
      destination,
      signal: options.signal,
      onProgress: (received, total) => {
        const fraction = total != null && total > 0 ? received / total : 0;
        report({
          phase: "downloading",
          percent: Math.max(
            1,
            downloadPercentAcrossFiles({ files: TEXT_MODEL_FILES, fileIndex: index, fileFraction: fraction }),
          ),
          message: formatTextModelDownloadMessage(received, total),
        });
      },
    });
  }
  if (!textEmbeddingModelReady(options.rootDir)) {
    throw new Error("Text search model download finished without the quantized weights.");
  }
  report({ phase: "ready", percent: 100, message: "Text search model ready" });
}

async function writeStubFiles(rootDir: string): Promise<void> {
  for (const file of TEXT_MODEL_FILES) {
    const destination = path.join(rootDir, file.relativePath);
    await fs.promises.mkdir(path.dirname(destination), { recursive: true });
    await fs.promises.writeFile(destination, "stub");
  }
}

function fileReady(filePath: string): boolean {
  try {
    return fs.statSync(filePath).size > 0;
  } catch {
    return false;
  }
}
