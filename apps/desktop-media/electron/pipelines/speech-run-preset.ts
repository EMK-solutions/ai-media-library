import type { JobSpec } from "./pipeline-scheduler";
import type { ComposedBundle, PipelinePreset } from "./preset-registry";

export const SPEECH_RUN_PRESET_ID = "speech-run";

function asRecord(args: unknown): Record<string, unknown> {
  return typeof args === "object" && args !== null ? (args as Record<string, unknown>) : {};
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function optionalBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** Download any missing models, then transcribe. Each finished video is embedded before the next one. */
export function buildSpeechRunBundle(args: Record<string, unknown>): ComposedBundle {
  const folderPath = typeof args.folderPath === "string" ? args.folderPath : "";
  const downloadSpeech = args.downloadSpeechModel === true;
  const downloadText = args.downloadTextModel === true;
  const speechJobId = "speech-model";
  const textJobId = "search-text-model";
  const transcribeJobId = "video-speech-to-text";
  const jobs: JobSpec[] = [];
  if (downloadSpeech) {
    jobs.push({
      jobId: speechJobId,
      pipelineId: "speech-model-init",
      params: { forceRefresh: false },
    });
  }
  if (downloadText) {
    jobs.push({
      jobId: textJobId,
      pipelineId: "text-embedding-model-init",
      params: { forceRefresh: false },
      ...(downloadSpeech
        ? { inputBinding: { fromJobId: speechJobId, mapper: () => ({}) } }
        : {}),
    });
  }
  const upstreamId = downloadText ? textJobId : downloadSpeech ? speechJobId : null;
  jobs.push({
    jobId: transcribeJobId,
    pipelineId: "video-speech-to-text",
    params: {
      folderPath,
      recursive: args.recursive !== false,
      mode: args.mode === "all" ? "all" : "missing",
      indexForSearch: args.indexForSearch !== false,
      wordTimestamps: optionalBoolean(args.wordTimestamps),
      includeSilenceSpans: optionalBoolean(args.includeSilenceSpans),
      silenceMinMs: optionalNumber(args.silenceMinMs),
      fillerDetection: optionalBoolean(args.fillerDetection),
      fillerWords: optionalString(args.fillerWords),
      language: optionalString(args.language),
    },
    ...(upstreamId ? { inputBinding: { fromJobId: upstreamId, mapper: () => ({}) } } : {}),
  });
  const trimmed = folderPath.trim();
  return {
    displayName: trimmed.length > 0 ? `Video speech to text — ${trimmed}` : "Video speech to text",
    jobs,
  };
}

export const speechRunPreset: PipelinePreset = {
  id: SPEECH_RUN_PRESET_ID,
  displayName: "Video speech to text",
  build: (args) => buildSpeechRunBundle(asRecord(args)),
};
