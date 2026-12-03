import type { DesktopApi } from "../../shared/ipc";
import type { DesktopStore } from "../stores/desktop-store";
import { whenDatabaseReady } from "./database-startup-gate";

type SemanticEmbeddingStatus = Awaited<ReturnType<DesktopApi["getSemanticEmbeddingStatus"]>>;

export function semanticCapabilityLabel(status: SemanticEmbeddingStatus): string {
  const textReady = status.textEmbeddingReady || status.onnxTextEmbeddingReady;
  if (!textReady) {
    return `Embedding model unavailable: ${status.lastProbeError ?? "text embedding failed"}`;
  }
  let vision: string;
  if (status.visionOnnxReady) {
    vision = "Direct vision embedding ready (nomic-embed-vision ONNX).";
  } else if (status.visionModelReady) {
    vision = "Text embedding ready; using VLM caption fallback (slower).";
  } else {
    vision = "Text embedding ready; vision model unavailable (images without AI metadata will be skipped).";
  }
  const backend = ` Vector backend: ${status.vectorBackend}.`;
  const backendError = status.vectorBackendError
    ? ` sqlite-vec fallback reason: ${status.vectorBackendError}`
    : "";
  return `${vision}${backend}${backendError}`;
}

/** Waits until SQLite is open. The status call can load the text embedding pipeline. */
export async function loadSemanticCapability(store: DesktopStore): Promise<void> {
  await whenDatabaseReady();
  try {
    const status = await window.desktopApi.getSemanticEmbeddingStatus();
    store.setState((s) => {
      s.semanticCapabilityLabel = semanticCapabilityLabel(status);
    });
  } catch {
    store.setState((s) => {
      s.semanticCapabilityLabel = "Embedding capability status unavailable.";
    });
  }
}
