import { app } from "electron";
import { resolveHuggingfaceModelsRoot } from "../../app-paths";
import { TEXT_EMBED_DOWNLOAD_TITLE } from "../../../src/shared/ai-model-download-labels";
import { ensureTextEmbeddingModel } from "../../text-embedding/ensure-text-embedding-model";
import { resetTextEmbedder } from "../../text-embedding/qwen3-text-embedder";
import { textEmbeddingModelDir } from "../../text-embedding/text-model-paths";
import type { PipelineDefinition } from "../pipeline-registry";

export interface TextEmbeddingModelInitParams {
  forceRefresh?: boolean;
}

export interface TextEmbeddingModelInitOutput {
  ready: boolean;
}

function validateParams(params: unknown):
  | { ok: true; value: TextEmbeddingModelInitParams }
  | { ok: false; issues: string } {
  if (params !== undefined && (typeof params !== "object" || params === null)) {
    return { ok: false, issues: "params must be an object" };
  }
  const candidate = (params ?? {}) as Record<string, unknown>;
  return { ok: true, value: { forceRefresh: candidate.forceRefresh === true } };
}

export const textEmbeddingModelInitDefinition: PipelineDefinition<
  TextEmbeddingModelInitParams,
  TextEmbeddingModelInitOutput
> = {
  id: "text-embedding-model-init",
  displayName: TEXT_EMBED_DOWNLOAD_TITLE,
  concurrencyGroup: "io",
  validateParams,
  run: async (ctx, params) => {
    if (params.forceRefresh === true) resetTextEmbedder();
    await ensureTextEmbeddingModel({
      rootDir: textEmbeddingModelDir(resolveHuggingfaceModelsRoot(app)),
      forceRefresh: params.forceRefresh === true,
      signal: ctx.signal,
      onProgress: (progress) => {
        ctx.report({
          type: "phase-changed",
          phase: progress.phase,
          processed: progress.percent,
          total: 100,
          message: progress.message,
        });
      },
    });
    return { ready: true };
  },
};
