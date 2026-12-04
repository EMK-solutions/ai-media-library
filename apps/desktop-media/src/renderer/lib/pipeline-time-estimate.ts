/** Pure time-left math for pipeline queue cards. */

export interface SpeechMediaProgress {
  processedMediaSec: number;
  totalMediaSec: number;
  currentFileDurationSec: number | null;
  currentFileProgressPercent: number | null;
  speechRateStartedAt: number | null;
}

export function readSpeechMediaProgress(details: unknown): SpeechMediaProgress | null {
  if (typeof details !== "object" || details === null) return null;
  const record = details as Record<string, unknown>;
  if (!("totalMediaSec" in record) && !("processedMediaSec" in record)) return null;
  return {
    processedMediaSec: finiteNumber(record.processedMediaSec) ?? 0,
    totalMediaSec: finiteNumber(record.totalMediaSec) ?? 0,
    currentFileDurationSec: positiveNumber(record.currentFileDurationSec),
    currentFileProgressPercent: finiteNumber(record.currentFileProgressPercent),
    speechRateStartedAt: finiteNumber(record.speechRateStartedAt),
  };
}

/**
 * Remaining seconds from the average of every finished file in this phase.
 * `elapsedSeconds` is the time since the phase rate clock started, not a later tick.
 */
export function fileCountEtaSeconds(elapsedSeconds: number, processed: number, total: number): number | null {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return null;
  if (!Number.isFinite(total) || total <= 0) return null;
  const done = Math.max(0, Math.min(processed, total));
  if (done <= 0 || done >= total) return null;
  return elapsedSeconds * ((total - done) / done);
}

/**
 * Remaining seconds from all audio processed so far, including the current file's Whisper percent.
 * `elapsedSeconds` must already exclude model-load time (measured from `speechRateStartedAt`).
 */
export function speechMediaEtaSeconds(input: {
  elapsedSeconds: number;
  processedMediaSec: number;
  totalMediaSec: number;
  currentFileDurationSec: number | null;
  currentFileProgressPercent: number | null;
}): number | null {
  if (!Number.isFinite(input.elapsedSeconds) || input.elapsedSeconds <= 0) return null;
  if (!Number.isFinite(input.totalMediaSec) || input.totalMediaSec <= 0) return null;
  const done = effectiveProcessedMediaSec(input);
  if (done <= 0) return null;
  const remaining = input.totalMediaSec - done;
  if (remaining <= 0) return null;
  return (input.elapsedSeconds / done) * remaining;
}

export function etaTargetMs(nowMs: number, etaSeconds: number): number {
  return nowMs + etaSeconds * 1000;
}

/** Seconds left on a snapshot. Later `nowMs` counts down and does not grow the estimate. */
export function countdownSeconds(targetMs: number, nowMs: number): number {
  return (targetMs - nowMs) / 1000;
}

function effectiveProcessedMediaSec(input: {
  processedMediaSec: number;
  currentFileDurationSec: number | null;
  currentFileProgressPercent: number | null;
}): number {
  const finished = Number.isFinite(input.processedMediaSec) ? Math.max(0, input.processedMediaSec) : 0;
  const duration = input.currentFileDurationSec;
  const percent = input.currentFileProgressPercent;
  if (duration == null || percent == null || duration <= 0 || !Number.isFinite(percent)) return finished;
  const fraction = Math.min(100, Math.max(0, percent)) / 100;
  return finished + duration * fraction;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function positiveNumber(value: unknown): number | null {
  const parsed = finiteNumber(value);
  return parsed != null && parsed > 0 ? parsed : null;
}
