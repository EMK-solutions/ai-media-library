function isEmbeddingStep(extra: Record<string, unknown>): boolean {
  return extra.speechStep === "embed" || extra.speechStep === "embed-loading";
}

/** Cumulative audio seconds for a video speech-to-text run. */

export interface SpeechMediaTimingDetails {
  processedMediaSec: number;
  totalMediaSec: number;
  currentFileDurationSec?: number;
  currentFileProgressPercent?: number;
  speechRateStartedAt?: number;
}

export function speechProgressDetails(
  counts: Record<string, number>,
  timing: SpeechMediaTiming,
  extra: Record<string, unknown>,
  loadingModelId: string,
): Record<string, unknown> {
  return {
    ...counts,
    ...timing.details(),
    ...extra,
    ...(timing.hasRateStarted() || isEmbeddingStep(extra)
      ? {}
      : { loadingModel: loadingModelId, loadingModelSlow: true }),
  };
}

export interface SpeechMediaTiming {
  details: () => SpeechMediaTimingDetails;
  hasRateStarted: () => boolean;
  beginFile: (index: number, nowMs: number) => void;
  noteDuration: (index: number, durationSec: number) => void;
  noteProgress: (percent: number, nowMs: number) => void;
  finishCurrent: () => void;
}

/** Keeps a duration only when it is a positive finite number of seconds. */
export function knownDurationSec(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

/**
 * Tracks known audio length across a run.
 * Files with no duration stay out of both the processed and total totals until a duration arrives.
 * The rate clock starts at the first Whisper progress line so model load is not part of the rate.
 * A file that finishes with no earlier progress line starts the clock when that file started.
 */
export function createSpeechMediaTiming(durationsSec: Array<number | null>): SpeechMediaTiming {
  const known = durationsSec.map((value) => knownDurationSec(value));
  let processedMediaSec = 0;
  let totalMediaSec = known.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  let currentIndex: number | null = null;
  let currentFileStartedAt: number | null = null;
  let currentFileProgressPercent: number | null = null;
  let speechRateStartedAt: number | null = null;

  const details = (): SpeechMediaTimingDetails => {
    const currentDuration = currentIndex == null ? null : known[currentIndex] ?? null;
    return {
      processedMediaSec,
      totalMediaSec,
      ...(currentDuration != null ? { currentFileDurationSec: currentDuration } : {}),
      ...(currentFileProgressPercent != null
        ? { currentFileProgressPercent }
        : {}),
      ...(speechRateStartedAt != null ? { speechRateStartedAt } : {}),
    };
  };

  return {
    details,
    hasRateStarted: () => speechRateStartedAt != null,
    beginFile: (index: number, nowMs: number): void => {
      currentIndex = index;
      currentFileStartedAt = nowMs;
      currentFileProgressPercent = null;
    },
    noteDuration: (index: number, durationSec: number): void => {
      const next = knownDurationSec(durationSec);
      if (next == null || known[index] != null) return;
      known[index] = next;
      totalMediaSec += next;
    },
    noteProgress: (percent: number, nowMs: number): void => {
      if (!Number.isFinite(percent)) return;
      currentFileProgressPercent = Math.min(100, Math.max(0, percent));
      if (speechRateStartedAt != null) return;
      const finishing = currentFileProgressPercent >= 100 && currentFileStartedAt != null;
      speechRateStartedAt = finishing ? currentFileStartedAt : nowMs;
    },
    finishCurrent: (): void => {
      if (speechRateStartedAt == null && currentFileStartedAt != null) {
        speechRateStartedAt = currentFileStartedAt;
      }
      if (currentIndex != null) {
        const duration = known[currentIndex];
        if (duration != null) processedMediaSec += duration;
      }
      currentIndex = null;
      currentFileStartedAt = null;
      currentFileProgressPercent = null;
    },
  };
}
