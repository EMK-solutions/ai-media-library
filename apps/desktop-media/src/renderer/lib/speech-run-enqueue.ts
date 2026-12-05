import { SPEECH_MODEL_DOWNLOAD_TITLE, TEXT_EMBED_DOWNLOAD_TITLE } from "../../shared/ai-model-download-labels";
import type { SpeechAnalysisSettings } from "../../shared/ipc";
import type { EnqueueBundleResponse } from "../../shared/pipeline-ipc";

const SPEECH_RUN_PRESET_ID = "speech-run";

export interface SpeechModelGaps {
  speechReady: boolean;
  textReady: boolean;
}

export async function readSpeechModelGaps(): Promise<SpeechModelGaps> {
  const [speech, text] = await Promise.all([
    window.desktopApi.getSpeechModelCacheStatus(),
    window.desktopApi.getTextEmbeddingModelCacheStatus(),
  ]);
  return { speechReady: speech.hasLocalCopy, textReady: text.hasLocalCopy };
}

/** Play should ask before downloading. Text is included when search embedding is on and that model is missing. */
export function speechRunNeedsDownload(input: SpeechModelGaps & { indexForSearch: boolean }): boolean {
  return !input.speechReady || (input.indexForSearch && !input.textReady);
}

/** The download confirm is the opt-in. Once video speech is enabled, Play starts without it. */
export function speechPlayNeedsDownloadConfirm(enabled: boolean, gaps: SpeechModelGaps): boolean {
  return !enabled && speechRunNeedsDownload({ ...gaps, indexForSearch: true });
}

function rejectionMessage(result: EnqueueBundleResponse): string {
  if (result.ok) return "";
  const rejection = result.rejection;
  if (rejection.kind === "validation-failed") return rejection.issues;
  if (rejection.kind === "unknown-pipeline") return `Unknown pipeline: ${rejection.pipelineId}`;
  return rejection.reason;
}

export async function enqueueSpeechRun(options: {
  folderPath: string;
  recursive?: boolean;
  overrideExisting?: boolean;
  downloadSpeechModel?: boolean;
  downloadTextModel?: boolean;
  indexForSearch?: boolean;
  speechSettings?: SpeechAnalysisSettings;
}): Promise<void> {
  const folderPath = options.folderPath.trim();
  if (!folderPath) throw new Error("Folder path is required.");
  const settings = options.speechSettings;
  const result = await window.desktopApi.pipelines.enqueueBundle({
    kind: "preset",
    payload: {
      presetId: SPEECH_RUN_PRESET_ID,
      args: {
        folderPath,
        recursive: options.recursive !== false,
        mode: options.overrideExisting === true ? "all" : "missing",
        downloadSpeechModel: options.downloadSpeechModel === true,
        downloadTextModel: options.downloadTextModel === true,
        indexForSearch: options.indexForSearch !== false,
        wordTimestamps: settings?.wordTimestamps,
        includeSilenceSpans: settings?.includeSilenceSpans,
        silenceMinMs: settings?.silenceMinMs,
        fillerDetection: settings?.fillerDetection,
        fillerWords: settings?.fillerWords,
        language: settings?.language,
      },
    },
  });
  if (!result.ok) {
    if (result.rejection.kind === "duplicate-active-job") return;
    throw new Error(rejectionMessage(result) || "Could not start video speech to text.");
  }
}

export async function enqueueSpeechModelDownload(forceRefresh = false): Promise<void> {
  const result = await window.desktopApi.pipelines.enqueueBundle({
    kind: "single-job",
    payload: {
      pipelineId: "speech-model-init",
      displayName: SPEECH_MODEL_DOWNLOAD_TITLE,
      params: { forceRefresh },
    },
  });
  if (!result.ok) {
    if (result.rejection.kind === "duplicate-active-job") return;
    throw new Error(rejectionMessage(result) || "Could not download the speech model.");
  }
}

export async function enqueueTextEmbeddingModelDownload(forceRefresh = false): Promise<void> {
  const result = await window.desktopApi.pipelines.enqueueBundle({
    kind: "single-job",
    payload: {
      pipelineId: "text-embedding-model-init",
      displayName: TEXT_EMBED_DOWNLOAD_TITLE,
      params: { forceRefresh },
    },
  });
  if (!result.ok) {
    if (result.rejection.kind === "duplicate-active-job") return;
    throw new Error(rejectionMessage(result) || "Could not download the search text model.");
  }
}
