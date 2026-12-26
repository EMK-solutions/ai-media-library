import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  detections: [] as Array<(ids: string[]) => void>,
  applyGpu: vi.fn<(gpuId: string) => void>(),
  resetDetector: vi.fn<() => void>(),
}));

vi.mock("./ai-inference-gpu", () => ({
  applyAiInferenceGpuPreference: mocks.applyGpu,
  detectAiInferenceGpuOptions: () =>
    new Promise((resolve) => mocks.detections.push((ids) => resolve(ids.map((id) => ({ id }))))),
}));
vi.mock("./native-face", () => ({
  resetAgeGenderEstimator: vi.fn(),
  resetLandmarkRefiner: vi.fn(),
  resetNativeDetector: mocks.resetDetector,
  resetNativeEmbedder: vi.fn(),
  resetOrientationClassifier: vi.fn(),
  resetYoloDetector: vi.fn(),
}));

const FOUND = ["auto", "dml:0", "dml:1"];
const FAILED = ["auto"];

let gpu: typeof import("./ai-inference-gpu-preference");

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const applied = (): string[] => mocks.applyGpu.mock.calls.map(([gpuId]) => gpuId);

/** Waits for the update and answers each detection that it starts. */
async function finish(update: Promise<void>, found = FOUND): Promise<void> {
  let done = false;
  const ended = update.finally(() => (done = true));
  ended.catch(() => undefined);
  while (!done) {
    mocks.detections.splice(0).forEach((resolve) => resolve(found));
    await settle();
  }
  await ended;
}

describe("GPU preference", () => {
  beforeEach(async () => {
    mocks.detections.length = 0;
    mocks.applyGpu.mockReset();
    mocks.resetDetector.mockReset();
    // The module remembers the applied GPU, as in a new start of the app.
    vi.resetModules();
    gpu = await import("./ai-inference-gpu-preference");
  });

  it("does nothing for saves that keep the GPU of the start", async () => {
    await finish(gpu.applyStartupGpuPreference("dml:0"));
    await gpu.applySavedGpuPreference("dml:0");
    await gpu.applySavedGpuPreference("dml:0");
    expect(applied()).toEqual(["dml:0"]);
    expect(mocks.detections).toHaveLength(0);
  });

  it("drops the sessions that were created with the default GPU before the start applied the choice", async () => {
    const start = gpu.applyStartupGpuPreference("dml:0");
    await settle();
    expect(mocks.resetDetector).not.toHaveBeenCalled();
    await finish(start);
    expect(mocks.resetDetector).toHaveBeenCalledOnce();
    expect(mocks.resetDetector.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.applyGpu.mock.invocationCallOrder[0]!);
    await gpu.applySavedGpuPreference("dml:0");
    expect(mocks.resetDetector).toHaveBeenCalledOnce();
  });

  it("needs no detection for the automatic choice, also when none is stored", async () => {
    await gpu.applyStartupGpuPreference(null);
    await gpu.applySavedGpuPreference("auto");
    expect(applied()).toEqual(["auto"]);
    expect(mocks.detections).toHaveLength(0);
    expect(mocks.resetDetector).not.toHaveBeenCalled();
  });

  it("applies another GPU once and drops the sessions", async () => {
    await finish(gpu.applyStartupGpuPreference("dml:0"));
    mocks.resetDetector.mockClear();
    await finish(gpu.applySavedGpuPreference("dml:1"));
    await gpu.applySavedGpuPreference("dml:1");
    expect(applied()).toEqual(["dml:0", "dml:1"]);
    expect(mocks.resetDetector).toHaveBeenCalledOnce();
  });

  it("ends quick saves of a, b and a with a", async () => {
    await finish(gpu.applyStartupGpuPreference("dml:0"));
    mocks.resetDetector.mockClear();
    const saves = ["dml:0", "dml:1", "dml:0"].map((id) => gpu.applySavedGpuPreference(id));
    await finish(Promise.all(saves).then(() => undefined));
    expect(applied()).toEqual(["dml:0", "dml:1", "dml:0"]);
    expect(mocks.resetDetector).toHaveBeenCalledTimes(2);
  });

  it("applies a save that comes before the start has read the settings, and not the older GPU of the start", async () => {
    const save = gpu.applySavedGpuPreference("dml:1");
    const start = gpu.applyStartupGpuPreference("dml:0");
    await finish(Promise.all([save, start]).then(() => undefined));
    expect(applied()).toEqual(["dml:1"]);
    expect(mocks.resetDetector).toHaveBeenCalledOnce();
  });

  it("applies a save that comes during the detection of the start after it", async () => {
    const start = gpu.applyStartupGpuPreference("dml:0");
    await settle();
    const save = gpu.applySavedGpuPreference("dml:1");
    await finish(Promise.all([start, save]).then(() => undefined));
    expect(applied()).toEqual(["dml:0", "dml:1"]);
  });

  it("looks for the GPU again with the next save when the detection failed", async () => {
    await finish(gpu.applyStartupGpuPreference("dml:0"), FAILED);
    mocks.resetDetector.mockClear();
    await finish(gpu.applySavedGpuPreference("dml:0"));
    await gpu.applySavedGpuPreference("dml:0");
    expect(applied()).toEqual(["dml:0", "dml:0"]);
    expect(mocks.resetDetector).not.toHaveBeenCalled();
  });

  it("tries again after an error, and drops the sessions then", async () => {
    await finish(gpu.applyStartupGpuPreference("dml:0"));
    mocks.resetDetector.mockClear();
    mocks.applyGpu.mockImplementationOnce(() => {
      throw new Error("no adapter");
    });
    await expect(finish(gpu.applySavedGpuPreference("dml:1"))).rejects.toThrow("no adapter");
    await finish(gpu.applySavedGpuPreference("dml:1"));
    expect(applied()).toEqual(["dml:0", "dml:1", "dml:1"]);
    expect(mocks.resetDetector).toHaveBeenCalledOnce();
  });
});
