const PIPELINE_STEP_LABELS: Record<string, string> = {
  "speech-model-init": "Video speech model",
  "text-embedding-model-init": "Text embedding for search",
  "video-speech-to-text": "Video speech to text",
  "speech-search-index": "Add videos to search",
};

/** Short name for a pipeline step chip. Unknown ids stay as stored. */
export function pipelineStepLabel(pipelineId: string): string {
  return PIPELINE_STEP_LABELS[pipelineId] ?? pipelineId;
}
