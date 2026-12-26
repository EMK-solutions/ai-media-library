import { app, BrowserWindow, ipcMain } from "electron";
import { IPC_CHANNELS, type AppSettings } from "../../src/shared/ipc";
import {
  applyAiInferenceGpuPreference,
  detectAiInferenceGpuOptions,
  type AiInferenceGpuOption,
} from "../ai-inference-gpu";
import {
  resetAgeGenderEstimator,
  resetLandmarkRefiner,
  resetNativeDetector,
  resetNativeEmbedder,
  resetOrientationClassifier,
  resetYoloDetector,
} from "../native-face";
import { setPipelineConcurrencyConfig } from "../pipelines/concurrency-config";
import { writeSettings } from "../storage";

let lastGpuUpdate: Promise<void> = Promise.resolve();

export function registerSaveSettingsHandler(): void {
  ipcMain.handle(IPC_CHANNELS.saveSettings, (_event, settings: AppSettings) => saveSettings(settings));
}

/**
 * Writes at once and detects the GPU afterwards. Detection takes a different time for each save, so waiting for it
 * first could let an older save win, or lose a save when the app restarts to open another library.
 */
async function saveSettings(settings: AppSettings): Promise<void> {
  const gpuOptions = detectAiInferenceGpuOptions();
  const written = writeAndBroadcast(settings);
  const previousGpuUpdate = lastGpuUpdate;
  const gpuUpdate = written.then(async () => {
    const [options] = await Promise.all([gpuOptions, previousGpuUpdate]);
    try {
      applyGpuPreference(settings, options);
    } catch (error) {
      // The settings are saved and sent. A rejection would tell the window that the save failed.
      console.error("[settings] applying the GPU preference failed", error);
    }
  });
  // A failed save must not stop the ones after it.
  lastGpuUpdate = gpuUpdate.catch(() => undefined);
  return gpuUpdate;
}

/**
 * `writeSettings` keeps the order of the calls. Every save needs its own broadcast, also when a newer one waits:
 * the window counts them to skip the older ones (`settings-echo-guard.ts`).
 */
async function writeAndBroadcast(settings: AppSettings): Promise<void> {
  // Without a new folder that belongs to another library, so that it also leaves the window.
  const savedSettings = await writeSettings(app.getPath("userData"), settings);
  // Keep every renderer window aligned with disk — otherwise Zustand can still hold stale
  // folderScanning (etc.) and the next subscriber-driven saveSettings would overwrite IPC writes.
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(IPC_CHANNELS.settingsSaved, savedSettings);
  }
  // Push the latest pipeline-concurrency limits into the scheduler so the
  // next scheduling pass picks them up without an app restart.
  setPipelineConcurrencyConfig(settings.pipelineConcurrency);
}

function applyGpuPreference(settings: AppSettings, gpuOptions: AiInferenceGpuOption[]): void {
  applyAiInferenceGpuPreference(settings.aiInferencePreferredGpuId, gpuOptions);
  // Recreate ONNX sessions lazily with the newly selected GPU preference.
  resetNativeDetector();
  resetYoloDetector("yolov12n-face");
  resetYoloDetector("yolov12s-face");
  resetYoloDetector("yolov12m-face");
  resetYoloDetector("yolov12l-face");
  resetNativeEmbedder();
  resetOrientationClassifier("deep-image-orientation-v1");
  resetLandmarkRefiner("pfld-ghostone");
  resetAgeGenderEstimator("onnx-age-gender-v1");
}
