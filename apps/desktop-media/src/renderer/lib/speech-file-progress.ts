import { currentFileProgressPercent } from "./face-detection-progress-stats";

/**
 * Per-file line for video speech to text.
 * Transcription is step 1. Search embedding is step 2 and replaces the 100% line
 * instead of leaving the card looking finished.
 */
export function speechCurrentFileLine(fileName: string, details: unknown): string | null {
  const step = stringDetail(details, "speechStep");
  if (step === "transcribe") {
    const percent = currentFileProgressPercent(details);
    return percent == null ? `Transcribing: ${fileName}` : `Transcribing: ${fileName} (${percent}%)`;
  }
  if (step === "embed-loading") {
    return `Embedding for search: ${fileName} (loading model)`;
  }
  if (step === "embed") {
    const index = numberDetail(details, "embedChunkIndex");
    const total = numberDetail(details, "embedChunkTotal");
    if (total > 0) return `Embedding for search: ${fileName} (${index}/${total})`;
    return `Embedding for search: ${fileName}`;
  }
  return null;
}

function stringDetail(details: unknown, key: string): string | null {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberDetail(details: unknown, key: string): number {
  if (typeof details !== "object" || details === null) return 0;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
