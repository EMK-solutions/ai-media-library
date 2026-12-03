import type { App as ElectronApp } from "electron";
import { BrowserWindow } from "electron";
import {
  applyAiInferenceGpuPreference,
  detectAiInferenceGpuOptions,
} from "../ai-inference-gpu";
import { semanticEmbeddingStatusRef } from "../ipc/state";
import { migrateAiModelsLayout } from "../migrate-ai-models-layout";
import { ensureActiveModels, ensureAuxModel } from "../native-face";
import { setPipelineConcurrencyConfig } from "../pipelines/concurrency-config";
import { probeMultimodalEmbeddingSupport } from "../semantic-embeddings";
import { shouldSkipStartupAiModelsDownload } from "../startup-ai-models";
import { readSettings } from "../storage";
import {
  IPC_CHANNELS,
  DEFAULT_FACE_DETECTION_SETTINGS,
  type AppSettings,
  type FaceModelDownloadProgressEvent,
} from "../../src/shared/ipc";

function emitFaceModelDownloadProgress(event: FaceModelDownloadProgressEvent): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      try {
        win.webContents.send(IPC_CHANNELS.faceModelDownloadProgress, event);
      } catch {
        // Frame may be disposed after sleep/lock; safe to ignore.
      }
    }
  }
}

async function ensureStartupNativeFaceModels(
  faceDetection: AppSettings["faceDetection"],
  enableOrientation: boolean,
  onProgress: Parameters<typeof ensureActiveModels>[1],
): Promise<void> {
  await ensureActiveModels(faceDetection.detectorModel, onProgress);
  if (enableOrientation) {
    await ensureAuxModel("orientation", faceDetection.imageOrientationDetection.model, onProgress);
  }
  if (faceDetection.faceLandmarkRefinement.enabled) {
    await ensureAuxModel("landmarks", faceDetection.faceLandmarkRefinement.model, onProgress);
  }
  if (faceDetection.faceAgeGenderDetection.enabled) {
    await ensureAuxModel("age-gender", faceDetection.faceAgeGenderDetection.model, onProgress);
  }
}

function beginStartupNativeFaceModelEnsure(
  faceDetection: AppSettings["faceDetection"],
  enableOrientation: boolean,
): void {
  const modelsStart = Date.now();
  emitFaceModelDownloadProgress({
    type: "started",
    filename: null,
    message: "Downloading AI face detection and recognition models...",
    startedAtIso: new Date().toISOString(),
  });
  void ensureStartupNativeFaceModels(faceDetection, enableOrientation, (progress) => {
    emitFaceModelDownloadProgress({
      type: "progress",
      filename: progress.filename,
      downloadedBytes: progress.downloadedBytes,
      totalBytes: progress.totalBytes,
      percent: progress.percent,
      message: "Downloading AI face detection and recognition models...",
    });
  })
    .then(() => {
      emitFaceModelDownloadProgress({
        type: "completed",
        durationMs: Date.now() - modelsStart,
        message: "AI face detection and recognition models are ready.",
      });
    })
    .catch((error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      emitFaceModelDownloadProgress({
        type: "failed",
        durationMs: Date.now() - modelsStart,
        error: msg,
        message: "Failed to download AI face detection and recognition models.",
      });
      console.error(
        `[emk-face][models] ensure-fail durationMs=${Date.now() - modelsStart} error=${JSON.stringify(msg)}`,
      );
    });
}

/** Work that must not delay the first paint: model files, Ollama, GPU, face downloads. */
export async function startDesktopBackgroundServices(electronApp: ElectronApp): Promise<void> {
  await migrateAiModelsLayout(electronApp);
  semanticEmbeddingStatusRef.current = await probeMultimodalEmbeddingSupport();

  const skipStartupAiModels = shouldSkipStartupAiModelsDownload();
  try {
    const settings = await readSettings(electronApp.getPath("userData"));
    const gpuOptions = await detectAiInferenceGpuOptions();
    applyAiInferenceGpuPreference(settings.aiInferencePreferredGpuId, gpuOptions);
    setPipelineConcurrencyConfig(settings.pipelineConcurrency);
    if (!skipStartupAiModels) {
      beginStartupNativeFaceModelEnsure(
        settings.faceDetection,
        settings.wrongImageRotationDetection.enabled,
      );
    }
  } catch {
    if (!skipStartupAiModels) {
      beginStartupNativeFaceModelEnsure(DEFAULT_FACE_DETECTION_SETTINGS, true);
    }
  }
}
