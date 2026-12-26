import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "../../src/shared/ipc";

type SaveHandler = (event: unknown, settings: AppSettings) => Promise<void>;

const mocks = vi.hoisted(() => ({
  handlers: [] as unknown[],
  detections: [] as Array<() => void>,
  writeSettings: vi.fn<(userDataPath: string, settings: { clientId: string }) => Promise<void>>(),
  send: vi.fn<(channel: string, settings: { clientId: string }) => void>(),
}));

vi.mock("electron", () => ({
  app: { getPath: () => "user-data" },
  BrowserWindow: { getAllWindows: () => [{ webContents: { send: mocks.send } }] },
  ipcMain: { handle: (_channel: string, handler: unknown) => mocks.handlers.push(handler) },
}));
vi.mock("../ai-inference-gpu", () => ({
  applyAiInferenceGpuPreference: vi.fn(),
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
  return (mocks.handlers[0] as SaveHandler)({}, { ...DEFAULT_APP_SETTINGS, clientId });
}

const written = (): string[] => mocks.writeSettings.mock.calls.map(([, settings]) => settings.clientId);
const broadcast = (): string[] => mocks.send.mock.calls.map(([, settings]) => settings.clientId);

describe("saveSettings", () => {
  beforeEach(() => {
    mocks.detections.length = 0;
    mocks.send.mockReset();
    mocks.writeSettings.mockReset().mockResolvedValue(undefined);
  });

  it("lets the last save win when its GPU detection ends first", async () => {
    const older = save("older");
    const newer = save("newer");
    mocks.detections[1]!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(written()).toEqual([]);
    mocks.detections[0]!();
    await Promise.all([older, newer]);
    expect(written()).toEqual(["older", "newer"]);
    expect(broadcast()).toEqual(["older", "newer"]);
  });

  it("reports a failed save and still does the next one", async () => {
    mocks.writeSettings.mockRejectedValueOnce(new Error("disk full"));
    const failing = save("older");
    const next = save("newer");
    for (const finishDetection of mocks.detections) finishDetection();
    await expect(failing).rejects.toThrow("disk full");
    await next;
    expect(broadcast()).toEqual(["newer"]);
  });
});
