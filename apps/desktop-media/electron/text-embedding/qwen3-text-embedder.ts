import fs from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { app } from "electron";
import { resolveHuggingfaceModelsRoot } from "../app-paths";
import { enqueueEmbedJob } from "./embed-queue";
import { isTextEmbedStubbed, textEmbeddingModelReady } from "./ensure-text-embedding-model";
import { formatQwenQuery, TEXT_EMBEDDING_ONNX_REPO } from "./text-model-manifest";
import { textEmbeddingLocalModelRoot, textEmbeddingModelDir } from "./text-model-paths";

const STUB_DIMENSION = 32;

interface EmbedRequest {
  id: number;
  text: string;
}

interface EmbedResponse {
  id: number;
  vector?: number[];
  error?: string;
}

interface Waiter {
  resolve: (vector: number[]) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const waiters = new Map<number, Waiter>();
/** Serializes embeds. Cancel does not kill the worker, so the next call waits for the one in flight. */
let embedChain: Promise<void> = Promise.resolve();

export function textModelDirectory(): string {
  return textEmbeddingModelDir(resolveHuggingfaceModelsRoot(app));
}

export function isMultilingualTextModelReady(): boolean {
  return isTextEmbedStubbed() || textEmbeddingModelReady(textModelDirectory());
}

/** Drops a loaded embedding session so the next run reads the files on disk. */
export function resetTextEmbedder(): void {
  dropWorker();
}

/** Embed a search query. Uses the Qwen instruction prefix. */
export async function embedMultilingualQuery(text: string, signal?: AbortSignal): Promise<number[]> {
  return embedText(formatQwenQuery(text), signal);
}

/** Embed a caption, transcript chunk, or summary. No instruction prefix. */
export async function embedMultilingualDocument(text: string, signal?: AbortSignal): Promise<number[]> {
  return embedText(text, signal);
}

function embedText(text: string, signal?: AbortSignal): Promise<number[]> {
  const job = enqueueEmbedJob(embedChain, text, signal, (value) => {
    if (isTextEmbedStubbed()) return Promise.resolve(stubVector(value));
    return postToWorker(value);
  });
  embedChain = job.chain;
  return job.caller;
}

/** Posts one embed. Cancel must not terminate this worker: that crashes Electron mid-inference. */
function postToWorker(text: string): Promise<number[]> {
  const id = nextId;
  nextId += 1;
  return new Promise((resolve, reject) => {
    waiters.set(id, { resolve, reject });
    try {
      ensureWorker().postMessage({ id, text } satisfies EmbedRequest);
    } catch (error) {
      waiters.delete(id);
      reject(error instanceof Error ? error : new Error("Text embedding failed"));
    }
  });
}

function ensureWorker(): Worker {
  if (worker) return worker;
  const root = resolveHuggingfaceModelsRoot(app);
  const next = new Worker(resolveTextEmbedWorkerScript(), {
    workerData: {
      localModelPath: textEmbeddingLocalModelRoot(root),
      repo: TEXT_EMBEDDING_ONNX_REPO,
    },
  });
  next.on("message", (message: EmbedResponse) => {
    const waiter = waiters.get(message.id);
    if (!waiter) return;
    waiters.delete(message.id);
    if (message.vector) waiter.resolve(message.vector);
    else waiter.reject(new Error(message.error ?? "Text embedding failed"));
  });
  next.on("error", (error: Error) => {
    if (worker === next) worker = null;
    failAll(error);
  });
  next.on("exit", () => {
    if (worker === next) worker = null;
    failAll(new Error("Text embedding cancelled"));
  });
  worker = next;
  return next;
}

function dropWorker(): void {
  const current = worker;
  worker = null;
  if (!current) return;
  void current.terminate().catch(() => undefined);
}

function failAll(error: Error): void {
  const pending = [...waiters.entries()];
  waiters.clear();
  for (const [, waiter] of pending) waiter.reject(error);
}

function resolveTextEmbedWorkerScript(): string {
  const candidates = [
    path.join(__dirname, "qwen3-text-embed-worker.js"),
    path.join(__dirname, "..", "qwen3-text-embed-worker.js"),
  ];
  for (const candidate of candidates) {
    const unpacked = candidate.replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`);
    if (fs.existsSync(unpacked)) return unpacked;
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0]!;
}

function stubVector(text: string): number[] {
  const values = new Array<number>(STUB_DIMENSION).fill(0);
  for (let index = 0; index < text.length; index += 1) {
    values[index % STUB_DIMENSION] += text.charCodeAt(index) / 255;
  }
  return normalizeVector(values);
}

function normalizeVector(values: number[]): number[] {
  let sumSquares = 0;
  for (const value of values) sumSquares += value * value;
  if (sumSquares === 0) return values;
  const norm = Math.sqrt(sumSquares);
  return values.map((value) => value / norm);
}
