import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  detectorModel: "retinaface",
  createSession: vi.fn<(modelPath: string) => Promise<unknown>>(),
  ensureActiveModels: vi.fn<() => Promise<void>>(),
}));

vi.mock("electron", () => ({ app: { getPath: () => "user-data" } }));
vi.mock("onnxruntime-node", () => ({ InferenceSession: { create: mocks.createSession } }));
vi.mock("./storage", () => ({
  readSettings: async () => ({ faceDetection: { detectorModel: mocks.detectorModel } }),
}));
vi.mock("./native-face/model-manager", async (original) => ({
  ...(await original<typeof import("./native-face/model-manager")>()),
  getModelPath: (filename: string) => filename,
  isModelDownloaded: () => true,
  isDetectorModelDownloaded: () => true,
  areCoreModelsDownloaded: () => true,
  ensureActiveModels: mocks.ensureActiveModels,
}));

const EMBEDDER = "w600k_r50.onnx";
const SESSION = { inputNames: ["input"], outputNames: ["output"] };

/** Loads of one file fail. Several calls belong to one load, one for each kind of hardware. */
function failLoadsOf(filename: string | null): void {
  mocks.createSession.mockImplementation(async (modelPath) => {
    if (modelPath === filename) throw new Error("no memory");
    return SESSION;
  });
}

const loadsOf = (filename: string): number =>
  mocks.createSession.mock.calls.filter(([modelPath]) => modelPath === filename).length;

describe("ensureFaceDetectionServiceRunning", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    mocks.detectorModel = "retinaface";
    mocks.createSession.mockReset();
    mocks.ensureActiveModels.mockReset().mockResolvedValue(undefined);
  });

  it.each([
    ["retinaface", "retinaface_mv2.onnx"],
    ["yolov12s-face", "yolov12s-face.onnx"],
  ] as const)("tries a failed load of %s again with each new start", async (detectorModel, filename) => {
    mocks.detectorModel = detectorModel;
    const { ensureFaceDetectionServiceRunning, getFaceDetectionServiceStatus } = await import("./face-service");
    const { getDetector } = await import("./native-face/detector-registry");
    failLoadsOf(filename);
    await expect(getDetector(detectorModel).detect({ imagePath: "a.jpg" })).rejects.toThrow();
    expect((await getFaceDetectionServiceStatus()).healthy).toBe(false);

    const oneLoad = loadsOf(filename);
    await expect(ensureFaceDetectionServiceRunning()).resolves.toBe(false);
    expect(loadsOf(filename)).toBe(oneLoad * 2);

    failLoadsOf(null);
    await expect(ensureFaceDetectionServiceRunning()).resolves.toBe(true);
    expect((await getFaceDetectionServiceStatus()).healthy).toBe(true);
  });

  it("tries a failed load of the embedding model again", async () => {
    const { ensureFaceDetectionServiceRunning } = await import("./face-service");
    const { getNativeEmbeddingModelInfo } = await import("./native-face/arcface-embedder");
    failLoadsOf(EMBEDDER);
    await expect(getNativeEmbeddingModelInfo()).resolves.toBeNull();
    await expect(ensureFaceDetectionServiceRunning()).resolves.toBe(false);
    failLoadsOf(null);
    await expect(ensureFaceDetectionServiceRunning()).resolves.toBe(true);
  });

  it("loads nothing when no load has failed", async () => {
    const { ensureFaceDetectionServiceRunning } = await import("./face-service");
    await expect(ensureFaceDetectionServiceRunning()).resolves.toBe(true);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });
});
