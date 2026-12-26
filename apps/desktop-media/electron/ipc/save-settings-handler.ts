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

let newestSave = 0;
let lastGpuUpdate: Promise<void> = Promise.resolve();

export function registerSaveSettingsHandler(): void {
  ipcMain.handle(IPC_CHANNELS.saveSettings, (_event, settings: AppSettings) => saveSettings(settings));
}

/**
 * Writes at once and detects the GPU afterwards. Detection takes a different time for each save, so waiting for it
 * first could let an older save win, or lose a save when the app restarts to open another library.
 */
async function saveSettings(settings: AppSettings): Promise<void> {
  const saveNumber = ++newestSave;
  const gpuOptions = detectAiInferenceGpuOptions();
  const written = writeAndBroadcast(settings, saveNumber);
  const gpuUpdate = Promise.all([gpuOptions, written, lastGpuUpdate]).then(([options]) => {
    applyGpuPreference(settings, options);
  });
  // A failed save must not stop the ones after it.
  lastGpuUpdate = gpuUpdate.catch(() => undefined);
  return gpuUpdate;
}

/** `writeSettings` keeps the order of the calls. */
async function writeAndBroadcast(settings: AppSettings, saveNumber: number): Promise<void> {
  await writeSettings(app.getPath("userData"), settings);
  // A newer save is on its way. Sending this one would undo the newer change in the window for a moment.
  if (saveNumber !== newestSave) return;
  // Keep every renderer window aligned with disk — otherwise Zustand can still hold stale
  // folderScanning (etc.) and the next subscriber-driven saveSettings would overwrite IPC writes.
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(IPC_CHANNELS.settingsSaved, settings);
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
