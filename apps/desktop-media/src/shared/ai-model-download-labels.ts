/** Names shown in Settings help and on the pipeline queue. */
export const WHISPER_SPEECH_MODEL_LABEL = "Whisper large-v3-turbo";
export const QWEN_TEXT_EMBED_LABEL = "Qwen3-Embedding-0.6B";

/** Same shape as the face-model card: `AI model download - <purpose>`. */
export const SPEECH_MODEL_DOWNLOAD_TITLE = `AI model download - Video speech (${WHISPER_SPEECH_MODEL_LABEL})`;
export const TEXT_EMBED_DOWNLOAD_TITLE = `AI model download - Text embedding (${QWEN_TEXT_EMBED_LABEL})`;

export function pipelineModelDownloadTitle(pipelineId: string | undefined): string | null {
  if (pipelineId === "speech-model-init") return SPEECH_MODEL_DOWNLOAD_TITLE;
  if (pipelineId === "text-embedding-model-init") return TEXT_EMBED_DOWNLOAD_TITLE;
  return null;
}
