import { createRequire } from "node:module";
import { parentPort, workerData } from "node:worker_threads";
import { patchProcessReleaseForTransformersInElectronMain } from "../lib/patch-transformers-electron-main-environment";
import { TEXT_EMBEDDING_DTYPE } from "./text-model-manifest";

interface WorkerStart {
  localModelPath: string;
  repo: string;
}

interface EmbedRequest {
  id: number;
  text: string;
}

type FeatureExtractionPipeline = (
  inputs: string,
  options?: Record<string, unknown>,
) => Promise<{ data: Float32Array; dims: number[] }>;

const start = workerData as WorkerStart;
const requireTransformers = createRequire(__filename);
let pipelinePromise: Promise<FeatureExtractionPipeline> | null = null;

function normalizeVector(values: number[]): number[] {
  let sumSquares = 0;
  for (const value of values) sumSquares += value * value;
  if (sumSquares === 0) return values;
  const norm = Math.sqrt(sumSquares);
  return values.map((value) => value / norm);
}

async function getPipeline(): Promise<FeatureExtractionPipeline> {
  if (!pipelinePromise) pipelinePromise = createPipeline();
  try {
    return await pipelinePromise;
  } catch (error) {
    pipelinePromise = null;
    throw error;
  }
}

async function createPipeline(): Promise<FeatureExtractionPipeline> {
  patchProcessReleaseForTransformersInElectronMain();
  const transformers = requireTransformers("@huggingface/transformers") as {
    env: {
      localModelPath: string;
      allowRemoteModels: boolean;
      allowLocalModels: boolean;
    };
    pipeline: (task: string, model: string, options?: Record<string, unknown>) => Promise<FeatureExtractionPipeline>;
  };
  transformers.env.localModelPath = start.localModelPath;
  transformers.env.allowLocalModels = true;
  transformers.env.allowRemoteModels = false;
  return transformers.pipeline("feature-extraction", start.repo, {
    dtype: TEXT_EMBEDDING_DTYPE,
    device: "cpu",
    local_files_only: true,
  });
}

parentPort?.on("message", (message: EmbedRequest) => {
  void getPipeline()
    .then((pipe) => pipe(message.text, { pooling: "last_token", normalize: true }))
    .then((output) => {
      const width = output.dims[output.dims.length - 1] ?? output.data.length;
      const vector = normalizeVector(Array.from(output.data.slice(output.data.length - width)));
      parentPort?.postMessage({ id: message.id, vector });
    })
    .catch((error: unknown) => {
      const text = error instanceof Error ? error.message : "Text embedding failed";
      parentPort?.postMessage({ id: message.id, error: text });
    });
});
