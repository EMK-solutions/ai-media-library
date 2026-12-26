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

let lastSave: Promise<void> = Promise.resolve();

export function registerSaveSettingsHandler(): void {
  ipcMain.handle(IPC_CHANNELS.saveSettings, (_event, settings: AppSettings) => saveSettingsInOrder(settings));
}

/**
 * Detecting the GPU takes a different time for each save, so without the wait an older save could end last and win.
 * The detection itself does not wait, or many quick saves would add up to seconds.
 */
function saveSettingsInOrder(settings: AppSettings): Promise<void> {
  const save = Promise.all([detectAiInferenceGpuOptions(), lastSave]).then(([gpuOptions]) =>
    saveSettings(settings, gpuOptions),
  );
  // A failed save must not stop the ones after it.
  lastSave = save.catch(() => undefined);
  return save;
}

async function saveSettings(settings: AppSettings, gpuOptions: AiInferenceGpuOption[]): Promise<void> {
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
  await writeSettings(app.getPath("userData"), settings);
  // Keep every renderer window aligned with disk — otherwise Zustand can still hold stale
  // folderScanning (etc.) and the next subscriber-driven saveSettings would overwrite IPC writes.
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(IPC_CHANNELS.settingsSaved, settings);
  }
  // Push the latest pipeline-concurrency limits into the scheduler so the
  // next scheduling pass picks them up without an app restart.
  setPipelineConcurrencyConfig(settings.pipelineConcurrency);
}
