import { applyAiInferenceGpuPreference, detectAiInferenceGpuOptions } from "./ai-inference-gpu";
import {
  resetAgeGenderEstimator,
  resetLandmarkRefiner,
  resetNativeDetector,
  resetNativeEmbedder,
  resetOrientationClassifier,
  resetYoloDetector,
} from "./native-face";

type GpuId = string | null | undefined;

const AUTO = "auto";

/** `detected` is false when the detection did not list the GPU, so the next save looks for it again. */
let applied: { gpuId: string; detected: boolean } | null = null;
/** The GPU that the cached native sessions can have. Before the start applies the choice, they use the default. */
let sessionGpuId = AUTO;
let saveAsked = false;
let lastUpdate: Promise<void> = Promise.resolve();

/** For the start of the app. Does nothing when a save came first, because the settings read here are older. */
export function applyStartupGpuPreference(gpuId: GpuId): Promise<void> {
  return inOrder(async () => {
    if (saveAsked) return;
    await apply(gpuId ?? AUTO);
  });
}

/** For each save. Looks for GPUs and drops the native sessions only when the choice changed. */
export function applySavedGpuPreference(gpuId: GpuId): Promise<void> {
  saveAsked = true;
  return inOrder(async () => {
    const wanted = gpuId ?? AUTO;
    if (applied?.gpuId === wanted && applied.detected) return;
    await apply(wanted);
  });
}

/** One after another, so that the last choice wins although detection takes a different time for each. */
function inOrder(update: () => Promise<void>): Promise<void> {
  const next = lastUpdate.then(update);
  lastUpdate = next.catch(() => undefined);
  return next;
}

async function apply(gpuId: string): Promise<void> {
  const options = gpuId === AUTO ? [] : await detectAiInferenceGpuOptions();
  // Stays null when a call below fails, so the next save tries again.
  applied = null;
  applyAiInferenceGpuPreference(gpuId, options);
  if (sessionGpuId !== gpuId) {
    // Created again when they are needed, with the new GPU. A running job ends its image with the session it holds.
    resetNativeSessions();
    sessionGpuId = gpuId;
  }
  applied = { gpuId, detected: gpuId === AUTO || options.some((option) => option.id === gpuId) };
}

function resetNativeSessions(): void {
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
