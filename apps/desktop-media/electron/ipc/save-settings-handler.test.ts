import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "../../src/shared/ipc";

type SaveHandler = (event: unknown, settings: AppSettings) => Promise<void>;

const mocks = vi.hoisted(() => ({
  handlers: [] as unknown[],
  detections: [] as Array<() => void>,
  writeSettings: vi.fn<(userDataPath: string, settings: { clientId: string }) => Promise<{ clientId: string }>>(),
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

import { createSettingsEchoGuard } from "../../src/renderer/lib/settings-echo-guard";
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
    mocks.writeSettings.mockReset().mockImplementation(async (_userDataPath, settings) => settings);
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

  it("sends every save back, so that the window skips only the older ones and stays in sync", async () => {
    const guard = createSettingsEchoGuard();
    const applied: string[] = [];
    mocks.send.mockImplementation((_channel, settings) => {
      if (guard.shouldApplyBroadcast()) applied.push(settings.clientId);
    });
    const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
    guard.beginLocalSave();
    void save("a");
    guard.beginLocalSave();
    void save("b");
    // Not waiting for the GPU: no detection has ended yet.
    await settle();
    guard.beginLocalSave();
    void save("c");
    await settle();
    expect(broadcast()).toEqual(["a", "b", "c"]);
    expect(applied).toEqual(["b", "c"]);
    for (const finishDetection of mocks.detections) finishDetection();
  });

  it("sends the settings as saved, without a folder that belongs to another library", async () => {
    const saved = { ...DEFAULT_APP_SETTINGS, clientId: "a", libraryRoots: ["/own"] };
    mocks.writeSettings.mockResolvedValueOnce(saved);
    const saving = save("a");
    mocks.detections[0]!();
    await saving;
    expect(mocks.send.mock.calls.map(([, settings]) => settings)).toEqual([saved]);
  });

  it("does not report a saved change as failed when the GPU preference cannot be applied", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.applyGpu.mockImplementationOnce(() => {
      throw new Error("no adapter");
    });
    const saving = save("a");
    mocks.detections[0]!();
    await expect(saving).resolves.toBeUndefined();
    expect(broadcast()).toEqual(["a"]);
    vi.restoreAllMocks();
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
