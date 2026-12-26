import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "../../src/shared/ipc";

type SaveHandler = (event: unknown, settings: AppSettings) => Promise<void>;

const mocks = vi.hoisted(() => ({
  handlers: [] as unknown[],
  detections: [] as Array<() => void>,
  writeSettings: vi.fn<(userDataPath: string, settings: { clientId: string }) => Promise<void>>(),
  applyGpu: vi.fn<(gpuId: string) => void>(),
  send: vi.fn<(channel: string, settings: { clientId: string }) => void>(),
}));

vi.mock("electron", () => ({
  app: { getPath: () => "user-data" },
  BrowserWindow: { getAllWindows: () => [{ webContents: { send: mocks.send } }] },
  ipcMain: { handle: (_channel: string, handler: unknown) => mocks.handlers.push(handler) },
}));
vi.mock("../ai-inference-gpu", () => ({
  applyAiInferenceGpuPreference: mocks.applyGpu,
  detectAiInferenceGpuOptions: () => new Promise((resolve) => mocks.detections.push(() => resolve([]))),
}));
vi.mock("../native-face", () => ({
  resetAgeGenderEstimator: vi.fn(),
  resetLandmarkRefiner: vi.fn(),
  resetNativeDetector: vi.fn(),
  resetNativeEmbedder: vi.fn(),
  resetOrientationClassifier: vi.fn(),
  resetYoloDetector: vi.fn(),
}));
vi.mock("../pipelines/concurrency-config", () => ({ setPipelineConcurrencyConfig: vi.fn() }));
vi.mock("../storage", () => ({ writeSettings: mocks.writeSettings }));

import { registerSaveSettingsHandler } from "./save-settings-handler";

registerSaveSettingsHandler();

function save(clientId: string): Promise<void> {
  return (mocks.handlers[0] as SaveHandler)({}, {
    ...DEFAULT_APP_SETTINGS,
    clientId,
    aiInferencePreferredGpuId: clientId,
  });
}

const written = (): string[] => mocks.writeSettings.mock.calls.map(([, settings]) => settings.clientId);
const broadcast = (): string[] => mocks.send.mock.calls.map(([, settings]) => settings.clientId);

describe("saveSettings", () => {
  beforeEach(() => {
    mocks.detections.length = 0;
    mocks.send.mockReset();
    mocks.applyGpu.mockReset();
    mocks.writeSettings.mockReset().mockResolvedValue(undefined);
  });

  it("writes at once in the order of the calls, and lets the last GPU choice win", async () => {
    const older = save("older");
    const newer = save("newer");
    expect(written()).toEqual(["older", "newer"]);
    mocks.detections[1]!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.applyGpu).not.toHaveBeenCalled();
    mocks.detections[0]!();
    await Promise.all([older, newer]);
    expect(mocks.applyGpu.mock.calls.map(([gpuId]) => gpuId)).toEqual(["older", "newer"]);
  });

  it("sends only the newest settings back to the window, without waiting for the GPU", async () => {
    void save("older");
    void save("newer");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(broadcast()).toEqual(["newer"]);
    for (const finishDetection of mocks.detections) finishDetection();
  });

  it("reports a failed save and still does the next one", async () => {
    mocks.writeSettings.mockRejectedValueOnce(new Error("disk full"));
    const failing = save("older");
    const next = save("newer");
    for (const finishDetection of mocks.detections) finishDetection();
    await expect(failing).rejects.toThrow("disk full");
    await next;
    expect(broadcast()).toEqual(["newer"]);
    expect(mocks.applyGpu.mock.calls.map(([gpuId]) => gpuId)).toEqual(["newer"]);
  });
});
