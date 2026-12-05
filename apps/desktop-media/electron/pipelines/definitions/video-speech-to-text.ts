import path from "node:path";
import { app } from "electron";
import type { SpeechAnalysisOptions } from "@emk/media-metadata-core";
import { resolveModelsPath } from "../../app-paths";
import { getSpeechAnalyzedPaths, markSpeechAnalysisFailed, upsertSpeechAnalysisResult } from "../../db/speech-analysis-store";
import { getVideoDurationSecForPath } from "../../db/video-face-tracks";
import { listFolderVideos } from "../../fs-media";
import { collectFoldersRecursivelyWithProgress, ensureCatalogForImagesWithProgress } from "../../ipc/folder-utils";
import { ensureWhisperCompanionFiles, listWhisperRuntimeFiles } from "../../speech/install-whisper-binary";
import { speechModelFilesReady, speechModelFilesIn } from "../../speech/speech-model-paths";
import { SPEECH_MODEL_ID } from "../../speech/build-speech-analysis";
import { DEFAULT_SPEECH_LANGUAGE, whisperLanguageArg } from "../../speech/speech-language";
import { createSpeechMediaTiming, speechProgressDetails } from "../../speech/speech-media-timing";
import { transcribeVideoFile } from "../../speech/transcribe-video";
import { indexSpeechAnalysis } from "../../text-embedding/index-speech-analysis";
import { readSettings } from "../../storage";
import { DEFAULT_SPEECH_ANALYSIS_SETTINGS } from "../../../src/shared/ipc";
import type { PipelineDefinition } from "../pipeline-registry";

export interface VideoSpeechToTextParams {
  folderPath: string;
  recursive?: boolean;
  mode?: "missing" | "all";
  wordTimestamps?: boolean;
  includeSilenceSpans?: boolean;
  silenceMinMs?: number;
  fillerDetection?: boolean;
  fillerWords?: string;
  language?: string;
  /** When false, save the transcript without embedding it for search. */
  indexForSearch?: boolean;
}

interface VideoSpeechSummary {
  total: number;
  completed: number;
  failed: number;
  skipped: number;
  withoutVoice: number;
}

function validateParams(params: unknown):
  | { ok: true; value: VideoSpeechToTextParams }
  | { ok: false; issues: string } {
  if (typeof params !== "object" || params === null) {
    return { ok: false, issues: "params must be an object" };
  }
  const candidate = params as Record<string, unknown>;
  const folderPath = typeof candidate.folderPath === "string" ? candidate.folderPath.trim() : "";
  if (!folderPath) return { ok: false, issues: "folderPath is required" };
  return {
    ok: true,
    value: {
      folderPath,
      recursive: candidate.recursive === true,
      mode: candidate.mode === "all" ? "all" : "missing",
      wordTimestamps: typeof candidate.wordTimestamps === "boolean" ? candidate.wordTimestamps : undefined,
      includeSilenceSpans:
        typeof candidate.includeSilenceSpans === "boolean" ? candidate.includeSilenceSpans : undefined,
      silenceMinMs: typeof candidate.silenceMinMs === "number" ? candidate.silenceMinMs : undefined,
      fillerDetection: typeof candidate.fillerDetection === "boolean" ? candidate.fillerDetection : undefined,
      fillerWords: typeof candidate.fillerWords === "string" ? candidate.fillerWords : undefined,
      language: typeof candidate.language === "string" ? candidate.language : undefined,
      indexForSearch: typeof candidate.indexForSearch === "boolean" ? candidate.indexForSearch : undefined,
    },
  };
}

export const videoSpeechToTextDefinition: PipelineDefinition<VideoSpeechToTextParams, VideoSpeechSummary> = {
  id: "video-speech-to-text",
  displayName: "Video speech to text",
  concurrencyGroup: "speech",
  validateParams,
  run: async (ctx, params) => {
    const files = speechModelFilesIn(resolveModelsPath(app));
    await ensureWhisperCompanionFiles(files);
    const runtimeFiles = await listWhisperRuntimeFiles(files.binaryPath);
    console.log("[speech] model files", {
      binaryPath: files.binaryPath,
      modelPath: files.modelPath,
      vadPath: files.vadPath,
      runtimeFiles,
    });
    if (!speechModelFilesReady(files)) {
      throw new Error("Speech model is not ready. Enable Video speech to text in Settings and wait for the download.");
    }
    if (process.platform === "win32" && !runtimeFiles.some((name) => name.toLowerCase().endsWith(".dll"))) {
      console.error(
        "[speech] whisper-cli.exe has no DLL files beside it. Transcription will fail until you choose Download again in Settings.",
      );
    }
    const settings = await readSpeechOptions(params);
    const indexForSearch = params.indexForSearch ?? settings.indexForSearch;
    const folders = params.recursive
      ? await collectFoldersRecursivelyWithProgress(params.folderPath)
      : [params.folderPath];
    const videos: Array<{ path: string; name: string }> = [];
    for (const folder of folders) {
      const listed = await listFolderVideos(folder);
      videos.push(...listed.map((item) => ({ path: item.path, name: item.name })));
    }
    await ensureCatalogForImagesWithProgress(videos.map((video) => video.path));
    const already = params.mode === "all" ? new Set<string>() : getSpeechAnalyzedPaths(videos.map((video) => video.path));
    const pending = videos.filter((video) => !already.has(video.path));
    let completed = 0;
    let failed = 0;
    let withoutVoice = 0;
    const skipped = videos.length - pending.length;
    const timing = createSpeechMediaTiming(pending.map((video) => getVideoDurationSecForPath(video.path)));
    const counts = (): Record<string, number> => ({ skipped, failed, completed, withoutVoice });
    const report = (
      message: string,
      extra: Record<string, unknown>,
      processed?: number,
    ): void => {
      ctx.report({
        type: "item-updated",
        ...(processed != null ? { processed, total: videos.length } : {}),
        message,
        details: speechProgressDetails(counts(), timing, { speechStep: "transcribe", ...extra }, SPEECH_MODEL_ID),
      });
    };
    ctx.report({
      type: "started",
      total: videos.length,
      message: skipped > 0 ? `Skipping ${skipped} already transcribed videos` : "Transcribing videos",
      details: { ...counts(), ...timing.details() },
    });
    for (let index = 0; index < pending.length; index += 1) {
      const video = pending[index]!;
      if (ctx.signal.aborted) break;
      timing.beginFile(index, Date.now());
      report(`Transcribing: ${video.name}`, { currentFile: video.path });
      try {
        const analysis = await transcribeVideoFile({
          videoPath: video.path,
          files,
          options: settings.options,
          includeSilenceSpans: settings.includeSilenceSpans,
          fillerLexicon: settings.fillerWords,
          language: settings.language,
          signal: ctx.signal,
          onDurationMs: (durationMs: number): void => {
            timing.noteDuration(index, durationMs / 1000);
            report(`Transcribing: ${video.name}`, { currentFile: video.path });
          },
          onProgress: (percent: number): void => {
            timing.noteProgress(percent, Date.now());
            report(`Transcribing: ${video.name}`, { currentFile: video.path });
          },
        });
        const mediaId = upsertSpeechAnalysisResult(video.path, analysis);
        if (mediaId && indexForSearch) {
          try {
            await indexSpeechAnalysis(mediaId, analysis, ctx.signal, (update) => {
              report(
                update.phase === "loading" ? "Loading text embedding model" : `Embedding for search: ${video.name}`,
                {
                  currentFile: video.path,
                  speechStep: update.phase === "loading" ? "embed-loading" : "embed",
                  embedChunkIndex: update.index,
                  embedChunkTotal: update.total,
                },
              );
            });
          } catch (indexError) {
            if (ctx.signal.aborted) break;
            const indexMessage = indexError instanceof Error ? indexError.message : "Speech search index failed";
            console.error("[speech-search] index failed", video.path, indexMessage);
          }
        }
        timing.noteDuration(index, analysis.duration_ms / 1000);
        timing.finishCurrent();
        completed += 1;
        if (!analysis.has_speech) withoutVoice += 1;
        report(path.basename(video.path), { path: video.path, currentFile: video.path }, skipped + completed + failed);
      } catch (error) {
        if (ctx.signal.aborted) break;
        timing.finishCurrent();
        failed += 1;
        const message = error instanceof Error ? error.message : "Speech transcription failed";
        console.error("[speech] failed", video.path, message);
        markSpeechAnalysisFailed(video.path, message);
        report(message, { path: video.path, currentFile: video.path, error: message }, skipped + completed + failed);
      }
    }
    return { total: videos.length, completed, failed, skipped, withoutVoice };
  },
};

async function readSpeechOptions(params: VideoSpeechToTextParams): Promise<{
  options: SpeechAnalysisOptions;
  includeSilenceSpans: boolean;
  fillerWords: string;
  language: string;
  indexForSearch: boolean;
}> {
  const stored = (await readSettings(app.getPath("userData"))).speechAnalysis ?? DEFAULT_SPEECH_ANALYSIS_SETTINGS;
  const silenceMinMs = clampSilence(params.silenceMinMs ?? stored.silenceMinMs);
  return {
    includeSilenceSpans: params.includeSilenceSpans ?? stored.includeSilenceSpans,
    fillerWords: params.fillerWords ?? stored.fillerWords,
    language: whisperLanguageArg(params.language ?? stored.language ?? DEFAULT_SPEECH_LANGUAGE),
    indexForSearch: stored.indexForSearch !== false,
    options: {
      word_timestamps: params.wordTimestamps ?? stored.wordTimestamps,
      silence_min_ms: silenceMinMs,
      filler_detection: params.fillerDetection ?? stored.fillerDetection,
    },
  };
}

function clampSilence(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SPEECH_ANALYSIS_SETTINGS.silenceMinMs;
  return Math.max(0, Math.min(60_000, Math.round(value)));
}
