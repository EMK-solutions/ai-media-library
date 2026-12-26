import type { App } from "electron";
import { expect, it, vi } from "vitest";
import { applyStartupGpuPreference } from "../ai-inference-gpu-preference";
import { setPipelineConcurrencyConfig } from "../pipelines/concurrency-config";
import { startDesktopBackgroundServices } from "./background-services";

const stored = { aiInferencePreferredGpuId: "dml:0", pipelineConcurrency: { stored: true } };

vi.mock("electron", () => ({ BrowserWindow: { getAllWindows: () => [] } }));
vi.mock("../ai-inference-gpu-preference", () => ({ applyStartupGpuPreference: vi.fn() }));
vi.mock("../ipc/state", () => ({ semanticEmbeddingStatusRef: { current: null } }));
vi.mock("../migrate-ai-models-layout", () => ({ migrateAiModelsLayout: async () => undefined }));
vi.mock("../native-face", () => ({ ensureActiveModels: vi.fn(), ensureAuxModel: vi.fn() }));
vi.mock("../pipelines/concurrency-config", () => ({ setPipelineConcurrencyConfig: vi.fn() }));
vi.mock("../semantic-embeddings", () => ({ probeMultimodalEmbeddingSupport: async () => null }));
vi.mock("../startup-ai-models", () => ({ shouldSkipStartupAiModelsDownload: () => true }));
vi.mock("../storage", () => ({ readSettings: async () => stored }));

it("sets the stored limits of the jobs before it waits for the GPU, so that a save meanwhile wins", async () => {
  const setLimits = vi.mocked(setPipelineConcurrencyConfig);
  const saved = { stored: false } as unknown as Parameters<typeof setPipelineConcurrencyConfig>[0];
  vi.mocked(applyStartupGpuPreference).mockImplementation(async () => setPipelineConcurrencyConfig(saved));
  await startDesktopBackgroundServices({ getPath: () => "user-data" } as unknown as App);
  expect(setLimits.mock.calls).toEqual([[stored.pipelineConcurrency], [saved]]);
});
