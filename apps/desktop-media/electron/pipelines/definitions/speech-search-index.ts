import { app } from "electron";
import { buildSpeechSearchChunks, normalizeMetadata } from "@emk/media-metadata-core";
import { resolveHuggingfaceModelsRoot } from "../../app-paths";
import { getDesktopDatabase } from "../../db/client";
import { DEFAULT_LIBRARY_ID } from "../../db/folder-analysis-status";
import { replaceSpeechChunkRows } from "../../db/speech-chunk-search";
import type { PipelineDefinition } from "../pipeline-registry";
import { ensureTextEmbeddingModel } from "../../text-embedding/ensure-text-embedding-model";
import { embedMultilingualDocument } from "../../text-embedding/qwen3-text-embedder";
import { TEXT_EMBEDDING_MODEL_ID } from "../../text-embedding/text-model-manifest";
import { textEmbeddingModelDir } from "../../text-embedding/text-model-paths";

export interface SpeechSearchIndexParams {
  folderPath?: string;
  recursive?: boolean;
  mode?: "missing" | "all";
}

export interface SpeechSearchIndexOutput {
  total: number;
  indexed: number;
  skipped: number;
  failed: number;
  cancelled: number;
}

function validateParams(params: unknown):
  | { ok: true; value: SpeechSearchIndexParams }
  | { ok: false; issues: string } {
  if (typeof params !== "object" || params === null) return { ok: false, issues: "params must be an object" };
  const candidate = params as Record<string, unknown>;
  const folderPath = typeof candidate.folderPath === "string" ? candidate.folderPath.trim() : "";
  return {
    ok: true,
    value: {
      folderPath: folderPath.length > 0 ? folderPath : undefined,
      recursive: candidate.recursive !== false,
      mode: candidate.mode === "all" ? "all" : "missing",
    },
  };
}

export const speechSearchIndexDefinition: PipelineDefinition<SpeechSearchIndexParams, SpeechSearchIndexOutput> = {
  id: "speech-search-index",
  displayName: "Index video speech for search",
  concurrencyGroup: "cpu",
  validateParams,
  run: async (ctx, params) => {
    const rootDir = textEmbeddingModelDir(resolveHuggingfaceModelsRoot(app));
    await ensureTextEmbeddingModel({
      rootDir,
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
    const candidates = loadCandidates(params);
    let indexed = 0;
    let skipped = 0;
    let failed = 0;
    let cancelled = 0;
    ctx.report({
      type: "phase-changed",
      phase: "indexing",
      processed: 0,
      total: candidates.length,
      message: `Adding ${candidates.length} videos to search`,
    });
    for (let index = 0; index < candidates.length; index += 1) {
      if (ctx.signal.aborted) {
        cancelled = candidates.length - index;
        break;
      }
      const row = candidates[index]!;
      try {
        const speech = normalizeMetadata(JSON.parse(row.ai_metadata)).speech_analysis;
        const drafts = speech && Array.isArray(speech.segments) ? buildSpeechSearchChunks(speech) : [];
        if (drafts.length === 0) {
          skipped += 1;
        } else {
          const vectors: number[][] = [];
          for (const draft of drafts) {
            if (ctx.signal.aborted) break;
            vectors.push(await embedMultilingualDocument(draft.text, ctx.signal));
          }
          if (ctx.signal.aborted) {
            cancelled = candidates.length - index;
            break;
          }
          replaceSpeechChunkRows(row.id, drafts, vectors, TEXT_EMBEDDING_MODEL_ID);
          indexed += 1;
        }
      } catch (error) {
        if (ctx.signal.aborted) {
          cancelled = candidates.length - index;
          break;
        }
        failed += 1;
        const message = error instanceof Error ? error.message : "Speech search index failed";
        console.error("[speech-search-index] failed", row.source_path, message);
      }
      ctx.report({
        type: "item-updated",
        processed: indexed + skipped + failed,
        total: candidates.length,
        message: `Speech search index ${indexed}/${candidates.length}`,
        details: { currentFile: row.source_path, indexed, skipped, failed },
      });
    }
    return { total: candidates.length, indexed, skipped, failed, cancelled };
  },
};

function loadCandidates(params: SpeechSearchIndexParams): Array<{ id: string; ai_metadata: string; source_path: string }> {
  const db = getDesktopDatabase();
  const missingFilter = params.mode === "all"
    ? ""
    : `AND NOT EXISTS (
         SELECT 1 FROM media_speech_chunks c
         WHERE c.media_item_id = media_items.id
           AND c.library_id = media_items.library_id
           AND c.model_version = ?
       )`;
  if (!params.folderPath) {
    return db.prepare(
      `SELECT id, ai_metadata, source_path FROM media_items
       WHERE library_id = ? AND media_kind = 'video' AND deleted_at IS NULL
         AND speech_analysis_processed_at IS NOT NULL AND ai_metadata IS NOT NULL
         ${missingFilter}`,
    ).all(DEFAULT_LIBRARY_ID, ...(params.mode === "all" ? [] : [TEXT_EMBEDDING_MODEL_ID])) as Array<{
      id: string;
      ai_metadata: string;
      source_path: string;
    }>;
  }
  const sep = params.folderPath.includes("/") ? "/" : "\\";
  const folderPrefix = params.folderPath.endsWith(sep) ? params.folderPath : params.folderPath + sep;
  const escaped = `${folderPrefix.replace(/[%_~]/g, "~$&")}%`;
  const folderFilter = params.recursive === false
    ? `AND source_path LIKE ? ESCAPE '~' AND instr(substr(source_path, length(?) + 1), ?) = 0`
    : `AND source_path LIKE ? ESCAPE '~'`;
  const folderArgs = params.recursive === false ? [escaped, folderPrefix, sep] : [escaped];
  const modelArgs = params.mode === "all" ? [] : [TEXT_EMBEDDING_MODEL_ID];
  return db.prepare(
    `SELECT id, ai_metadata, source_path FROM media_items
     WHERE library_id = ? AND media_kind = 'video' AND deleted_at IS NULL
       AND speech_analysis_processed_at IS NOT NULL AND ai_metadata IS NOT NULL
       ${folderFilter}
       ${missingFilter}`,
  ).all(DEFAULT_LIBRARY_ID, ...folderArgs, ...modelArgs) as Array<{
    id: string;
    ai_metadata: string;
    source_path: string;
  }>;
}
