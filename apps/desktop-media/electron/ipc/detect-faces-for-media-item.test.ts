import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FACE_DETECTION_SETTINGS, IPC_CHANNELS } from "../../src/shared/ipc";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => Promise<unknown>>(),
  detect: vi.fn(),
  save: vi.fn(),
  precheck: vi.fn(async () => "skipped"),
  orientation: vi.fn<() => { correctionAngleClockwise: 90 } | null>(() => null),
  cleanup: vi.fn(async () => undefined),
}));

vi.mock("electron", () => ({
  app: { getPath: () => "/user-data" },
  BrowserWindow: {},
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => Promise<unknown>) =>
      mocks.handlers.set(channel, handler),
  },
}));
vi.mock("../storage", () => ({ readSettings: async () => ({ wrongImageRotationDetection: { enabled: false } }) }));
vi.mock("../face-detection", () => ({ detectFacesInPhotoWithOrientation: mocks.detect }));
vi.mock("../db/media-analysis", () => ({
  getOrientationDetectionStateByPath: mocks.orientation,
  upsertFaceDetectionResult: mocks.save,
}));
vi.mock("../db/folder-analysis-status", () => ({ DEFAULT_LIBRARY_ID: "local-default" }));
vi.mock("../db/sync-log", () => ({}));
vi.mock("../face-service", () => ({}));
vi.mock("../native-face", () => ({ ensureAuxModel: vi.fn() }));
vi.mock("../fs-media", () => ({}));
vi.mock("../orientation-preprocess", () => ({ runWrongImageRotationPrecheck: mocks.precheck }));
vi.mock("../photo-analysis", () => ({
  createRotatedTempImage: async () => ({ path: "/tmp/rotated.jpg", cleanup: mocks.cleanup }),
}));
vi.mock("../face-rotation-check", () => ({
  transformFacesToOriginalCoordinates: ({ faces }: { faces: unknown }) => faces,
}));
vi.mock("./progress-emitters", () => ({}));
vi.mock("./folder-utils", () => ({}));
vi.mock("./face-embedding-handlers", () => ({ autoChainEmbeddings: vi.fn() }));
vi.mock("./power-save-manager", () => ({}));
vi.mock("./state", () => ({
  runningJobs: new Map(),
  runningFaceClusteringJobs: new Map(),
  runningFaceDetectionJobs: new Map(),
  runningMetadataScanJobs: new Map(),
  runningPathAnalysisJobs: new Map(),
  runningImageRotationJobs: new Map(),
  detectedFacesByFolder: new Map(),
  semanticIndexJobRef: { current: null },
}));
vi.mock("./tv-broadcast-handlers", () => ({ stopTvBroadcastAndNotify: vi.fn() }));
vi.mock("../tv-broadcast-server", () => ({ getTvBroadcastStatus: () => ({ active: false }) }));
vi.mock("../pipelines/pipeline-scheduler", () => ({
  pipelineScheduler: { getSnapshot: () => ({ running: [], queued: [], recent: [] }), clearQueue: vi.fn() },
}));

import { listRunningWork, stopRunningJobs } from "../library-profiles/running-work";
import { registerFaceDetectionHandlers } from "./face-detection-handlers";

const detectForPhoto = (): Promise<unknown> =>
  mocks.handlers.get(IPC_CHANNELS.detectFacesForMediaItem)!(null, "/photos/a.jpg", DEFAULT_FACE_DETECTION_SETTINGS);

describe("detecting the faces of one photo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.orientation.mockReturnValue(null);
    registerFaceDetectionHandlers();
  });

  it("is listed as running work, and saves its result", async () => {
    mocks.detect.mockImplementation(async () => {
      expect(listRunningWork()).toMatchObject([{ kind: "job", label: "Detect faces" }]);
      return { faces: { faceCount: 0, faces: [] } };
    });
    expect(await detectForPhoto()).toEqual({ success: true, faceCount: 0 });
    expect(mocks.save).toHaveBeenCalledOnce();
    expect(listRunningWork()).toEqual([]);
  });

  it("saves nothing once it was stopped, also when the detection still answers", async () => {
    let answer: (result: unknown) => void = () => undefined;
    mocks.detect.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const detecting = expect(detectForPhoto()).resolves.toEqual({ success: false, faceCount: 0, stopped: true });
    await vi.waitFor(() => expect(mocks.detect).toHaveBeenCalled());
    const stopping = stopRunningJobs(5_000);
    answer({ faces: { faceCount: 0, faces: [] } });
    expect(await stopping).toBe(true);
    await detecting;
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("passes a failed detection on", async () => {
    mocks.detect.mockRejectedValue(new Error("Model is missing."));
    await expect(detectForPhoto()).rejects.toThrow("Model is missing.");
  });

  it.each<[string, (signal: AbortSignal) => Promise<unknown>]>([
    ["the detection ends early", (signal) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))))],
    [
      "the detection still answers",
      (signal) => new Promise((resolve) => signal.addEventListener("abort", () => resolve({ faces: { faceCount: 0, faces: [] } }))),
    ],
  ])("removes the rotated copy when it is stopped and %s", async (_name, detect) => {
    mocks.orientation.mockReturnValue({ correctionAngleClockwise: 90 });
    mocks.detect.mockImplementation(({ signal }: { signal: AbortSignal }) => detect(signal));
    const detecting = detectForPhoto();
    await vi.waitFor(() => expect(mocks.detect).toHaveBeenCalled());
    expect(mocks.cleanup).not.toHaveBeenCalled();
    expect(await stopRunningJobs(5_000)).toBe(true);
    expect(await detecting).toMatchObject({ stopped: true });
    expect(mocks.cleanup).toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
