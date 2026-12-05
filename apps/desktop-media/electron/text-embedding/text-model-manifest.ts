/** Logical id stored on embedding rows. Not comparable with Nomic vectors. */
export const TEXT_EMBEDDING_MODEL_ID = "Qwen/Qwen3-Embedding-0.6B";

/** Transformers.js ONNX build. Weights are Apache-2.0. */
export const TEXT_EMBEDDING_ONNX_REPO = "onnx-community/Qwen3-Embedding-0.6B-ONNX";

/**
 * Quantized weights on disk are `onnx/model_quantized.onnx`.
 * Transformers.js maps dtype `q8` to that `_quantized` suffix.
 * Leaving dtype unset loads fp32 `model.onnx`, which this app does not download.
 */
export const TEXT_EMBEDDING_DTYPE = "q8";

export const QWEN_RETRIEVAL_TASK =
  "Given a search query, retrieve relevant passages that answer the query";

export interface TextModelFile {
  relativePath: string;
  /** Relative size used to move the download bar before Content-Length is known. */
  weight: number;
}

export const TEXT_MODEL_FILES: readonly TextModelFile[] = [
  { relativePath: "config.json", weight: 1 },
  { relativePath: "tokenizer_config.json", weight: 1 },
  { relativePath: "tokenizer.json", weight: 12 },
  { relativePath: "onnx/model_quantized.onnx", weight: 613 },
];

export function textModelFileUrl(relativePath: string): string {
  const override = process.env.EMK_TEXT_MODEL_DOWNLOAD_BASE?.trim();
  if (override) return `${override.replace(/\/$/, "")}/${relativePath}`;
  return `https://huggingface.co/${TEXT_EMBEDDING_ONNX_REPO}/resolve/main/${relativePath}`;
}

/** Query side of Qwen3-Embedding. Documents are embedded as plain text. */
export function formatQwenQuery(query: string): string {
  return `Instruct: ${QWEN_RETRIEVAL_TASK}\nQuery:${query}`;
}

export function downloadPercentAcrossFiles(input: {
  files: readonly { weight: number }[];
  fileIndex: number;
  fileFraction: number;
}): number {
  const total = input.files.reduce((sum, file) => sum + file.weight, 0);
  if (total <= 0) return 0;
  let completed = 0;
  for (let index = 0; index < input.fileIndex; index += 1) {
    completed += input.files[index]?.weight ?? 0;
  }
  const current = input.files[input.fileIndex]?.weight ?? 0;
  const fraction = Math.min(1, Math.max(0, input.fileFraction));
  return Math.min(99, Math.round(((completed + current * fraction) / total) * 100));
}

export function formatTextModelDownloadMessage(received: number, total: number | null): string {
  const receivedMb = Math.max(0, received) / (1024 * 1024);
  const label = "Downloading Qwen3-Embedding-0.6B for text search";
  if (total != null && total > 0) {
    const totalMb = total / (1024 * 1024);
    return `${label} ${receivedMb.toFixed(0)} MB / ${totalMb.toFixed(0)} MB`;
  }
  return `${label} ${receivedMb.toFixed(0)} MB`;
}
