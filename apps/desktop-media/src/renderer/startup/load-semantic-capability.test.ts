// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DesktopApi } from "../../shared/ipc";
import { createDesktopStore } from "../stores/desktop-store";
import {
  __resetDatabaseStartupGateForTesting,
  publishDatabaseStartupProgress,
} from "./database-startup-gate";
import { loadSemanticCapability, semanticCapabilityLabel } from "./load-semantic-capability";

function embeddingStatus(
  overrides: Partial<Awaited<ReturnType<DesktopApi["getSemanticEmbeddingStatus"]>>> = {},
): Awaited<ReturnType<DesktopApi["getSemanticEmbeddingStatus"]>> {
  return {
    model: "nomic",
    textEmbeddingReady: true,
    onnxTextEmbeddingReady: false,
    visionModelReady: false,
    visionOnnxReady: false,
    lastProbeError: null,
    vectorBackend: "classic",
    vectorBackendError: null,
    indexingInProgress: false,
    currentJobId: null,
    currentFolderPath: null,
    ...overrides,
  };
}

describe("semanticCapabilityLabel", () => {
  it("explains a missing text model", () => {
    expect(
      semanticCapabilityLabel(embeddingStatus({ textEmbeddingReady: false, lastProbeError: "offline" })),
    ).toBe("Embedding model unavailable: offline");
  });

  it("describes direct vision, the caption fallback, and a sqlite-vec fallback", () => {
    expect(semanticCapabilityLabel(embeddingStatus({ visionOnnxReady: true }))).toContain(
      "Direct vision embedding ready",
    );
    expect(semanticCapabilityLabel(embeddingStatus({ visionModelReady: true }))).toContain(
      "VLM caption fallback",
    );
    expect(
      semanticCapabilityLabel(
        embeddingStatus({ vectorBackend: "classic", vectorBackendError: "extension missing" }),
      ),
    ).toContain("sqlite-vec fallback reason: extension missing");
  });
});

describe("loadSemanticCapability", () => {
  beforeEach(() => {
    __resetDatabaseStartupGateForTesting();
  });

  it("does not probe embeddings until the database is ready", async () => {
    const getSemanticEmbeddingStatus = vi.fn(async () => embeddingStatus({ visionOnnxReady: true }));
    window.desktopApi = { getSemanticEmbeddingStatus } as unknown as DesktopApi;
    const store = createDesktopStore();
    const pending = loadSemanticCapability(store);
    expect(getSemanticEmbeddingStatus).not.toHaveBeenCalled();

    publishDatabaseStartupProgress({ stage: "ready", label: "Database ready" });
    await pending;
    expect(getSemanticEmbeddingStatus).toHaveBeenCalledTimes(1);
    expect(store.getState().semanticCapabilityLabel).toContain("Direct vision embedding ready");
  });

  it("records an unavailable label when the probe fails", async () => {
    window.desktopApi = {
      getSemanticEmbeddingStatus: vi.fn(async () => {
        throw new Error("probe failed");
      }),
    } as unknown as DesktopApi;
    publishDatabaseStartupProgress({ stage: "ready", label: "Database ready" });
    const store = createDesktopStore();
    await loadSemanticCapability(store);
    expect(store.getState().semanticCapabilityLabel).toBe("Embedding capability status unavailable.");
  });
});
