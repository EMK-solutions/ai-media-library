import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createSession = vi.hoisted(() => vi.fn<() => Promise<unknown>>());

vi.mock("./onnx-provider-policy", () => ({ createOrtSessionWithFallback: createSession }));
vi.mock("./model-manager", () => ({
  getAuxModelFilename: () => "model.onnx",
  getAuxModelPath: () => "model.onnx",
  isAuxModelDownloaded: () => true,
}));

import { estimateAgeGender, isAgeGenderEstimatorReady } from "./age-gender-estimator";
import { isLandmarkRefinerReady, refineLandmarks } from "./landmark-refiner";
import { LOAD_RETRY_AFTER_MS } from "./model-load-retry";
import { isOrientationClassifierReady, predictOrientation } from "./orientation-classifier";

const image = { data: new Uint8Array(12), width: 2, height: 2, channels: 3 as const };
const bbox: [number, number, number, number] = [0, 0, 2, 2];

describe("optional models after a failed load", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    createSession.mockReset().mockRejectedValue(new Error("no memory"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    [
      "orientation",
      () => isOrientationClassifierReady("deep-image-orientation-v1"),
      () => predictOrientation({ image, model: "deep-image-orientation-v1" }),
    ],
    [
      "landmarks",
      () => isLandmarkRefinerReady("pfld-ghostone"),
      () => refineLandmarks({ image, bbox, model: "pfld-ghostone" }),
    ],
    [
      "age and gender",
      () => isAgeGenderEstimatorReady("onnx-age-gender-v1"),
      () => estimateAgeGender({ image, bbox, model: "onnx-age-gender-v1" }),
    ],
  ])("%s: skipped for a minute, then tried again", async (_name, isReady, use) => {
    expect(isReady()).toBe(true);
    await expect(use()).rejects.toThrow("no memory");
    expect(createSession).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LOAD_RETRY_AFTER_MS - 1);
    expect(isReady()).toBe(false);

    vi.advanceTimersByTime(1);
    expect(isReady()).toBe(true);
    await expect(use()).rejects.toThrow("no memory");
    expect(createSession).toHaveBeenCalledTimes(2);
    expect(isReady()).toBe(false);
  });
});
