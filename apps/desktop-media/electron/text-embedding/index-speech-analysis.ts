import type { SpeechAnalysisMetadata } from "@emk/media-metadata-core";
import { buildSpeechSearchChunks } from "@emk/media-metadata-core";
import { app } from "electron";
import { resolveHuggingfaceModelsRoot } from "../app-paths";
import { replaceSpeechChunkRows } from "../db/speech-chunk-search";
import { textEmbeddingModelReady } from "./ensure-text-embedding-model";
import { embedMultilingualDocument } from "./qwen3-text-embedder";
import { TEXT_EMBEDDING_MODEL_ID } from "./text-model-manifest";
import { textEmbeddingModelDir } from "./text-model-paths";

export interface SpeechIndexProgress {
  phase: "loading" | "chunk";
  index: number;
  total: number;
}

/** Embeds spoken chunks when the text model is already on disk. Skips quietly otherwise. */
export async function indexSpeechAnalysis(
  mediaItemId: string,
  analysis: SpeechAnalysisMetadata,
  signal?: AbortSignal,
  onProgress?: (progress: SpeechIndexProgress) => void,
): Promise<void> {
  const rootDir = textEmbeddingModelDir(resolveHuggingfaceModelsRoot(app));
  if (!textEmbeddingModelReady(rootDir)) return;
  const drafts = buildSpeechSearchChunks(analysis);
  if (drafts.length === 0) return;
  onProgress?.({ phase: "loading", index: 0, total: drafts.length });
  const vectors: number[][] = [];
  for (let index = 0; index < drafts.length; index += 1) {
    if (signal?.aborted) throw new Error("Text embedding cancelled");
    const draft = drafts[index]!;
    onProgress?.({ phase: "chunk", index: index + 1, total: drafts.length });
    vectors.push(await embedMultilingualDocument(draft.text, signal));
  }
  if (signal?.aborted) throw new Error("Text embedding cancelled");
  replaceSpeechChunkRows(mediaItemId, drafts, vectors, TEXT_EMBEDDING_MODEL_ID);
}
