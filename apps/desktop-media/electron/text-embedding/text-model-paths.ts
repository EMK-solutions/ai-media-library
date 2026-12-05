import path from "node:path";
import { TEXT_EMBEDDING_ONNX_REPO } from "./text-model-manifest";

/** Directory transformers.js reads when `localModelPath` is the Hugging Face models root. */
export function textEmbeddingModelDir(huggingfaceModelsRoot: string): string {
  return path.join(huggingfaceModelsRoot, "models", TEXT_EMBEDDING_ONNX_REPO);
}

export function textEmbeddingLocalModelRoot(huggingfaceModelsRoot: string): string {
  return path.join(huggingfaceModelsRoot, "models");
}
