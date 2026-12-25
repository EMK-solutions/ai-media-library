import { useEffect, useRef, useState } from "react";
import { formatTimeLeftCompact } from "../../../lib/eta-formatting";
import {
  countdownSeconds,
  etaTargetMs,
  fileCountEtaSeconds,
  speechMediaEtaSeconds,
} from "../../../lib/pipeline-time-estimate";

interface ProgressEtaParams {
  running: boolean;
  jobId: string | null;
  processed: number;
  total: number;
  /** Changing this resets the file-count rate (for example image to video). */
  phase?: string | null;
  /** Known audio seconds already finished. Speech only. */
  mediaProcessedSec?: number | null;
  /** Known audio seconds in this run, including files not started yet. Speech only. */
  mediaTotalSec?: number | null;
  mediaCurrentSec?: number | null;
  mediaCurrentPercent?: number | null;
  /** Wall-clock start of the speech rate, after model load. */
  mediaRateStartedAtMs?: number | null;
}

/**
 * Time left for a queue card.
 * The rate is snapshotted when progress changes, then counted down.
 * A long file that has not finished does not push the estimate upward.
 *
 * Progress changes only write a ref; the one-second timer is the only thing that sets state.
 * Setting state from the progress effect leaves an update pending after every progress commit,
 * and React counts a burst of those as nested updates and throws error 185 after 50 of them.
 */
export function useProgressEta({
  running,
  jobId,
  processed,
  total,
  phase,
  mediaProcessedSec,
  mediaTotalSec,
  mediaCurrentSec,
  mediaCurrentPercent,
  mediaRateStartedAtMs,
}: ProgressEtaParams): string | null {
  const rateClock = useRef<{ key: string; startedAtMs: number } | null>(null);
  const etaTarget = useRef<number | null>(null);
  const [shown, setShown] = useState<{ key: string; text: string | null } | null>(null);
  const rateKey = `${jobId ?? ""}|${phase ?? ""}`;

  useEffect(() => {
    if (!running) {
      rateClock.current = null;
      etaTarget.current = null;
      return;
    }
    const now = Date.now();
    if (rateClock.current?.key !== rateKey) {
      rateClock.current = { key: rateKey, startedAtMs: now };
    }
    const mediaTotal = mediaTotalSec ?? 0;
    const mediaEta =
      mediaTotal > 0 && mediaRateStartedAtMs != null
        ? speechMediaEtaSeconds({
            elapsedSeconds: (now - mediaRateStartedAtMs) / 1000,
            processedMediaSec: mediaProcessedSec ?? 0,
            totalMediaSec: mediaTotal,
            currentFileDurationSec: mediaCurrentSec ?? null,
            currentFileProgressPercent: mediaCurrentPercent ?? null,
          })
        : null;
    const fileEta = fileCountEtaSeconds((now - rateClock.current.startedAtMs) / 1000, processed, total);
    const etaSeconds = mediaTotal > 0 ? mediaEta : fileEta;
    etaTarget.current = etaSeconds == null ? null : etaTargetMs(now, etaSeconds);
  }, [
    running,
    rateKey,
    processed,
    total,
    mediaProcessedSec,
    mediaTotalSec,
    mediaCurrentSec,
    mediaCurrentPercent,
    mediaRateStartedAtMs,
  ]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const target = etaTarget.current;
      const text = target === null ? null : formatTimeLeftCompact(countdownSeconds(target, Date.now()));
      setShown((prev) => (prev?.key === rateKey && prev.text === text ? prev : { key: rateKey, text }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, rateKey]);

  // A text left over from the previous job or phase must not show under the new one.
  return running && shown?.key === rateKey ? shown.text : null;
}

/** Elapsed time since the job actually started. Independent of the rate snapshot. */
export function useRunningElapsed(startedAtMs: number | null): string | null {
  const [tickMs, setTickMs] = useState<number>(Date.now());

  useEffect(() => {
    if (startedAtMs == null) return;
    setTickMs(Date.now());
    const timer = window.setInterval(() => {
      setTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [startedAtMs]);

  if (startedAtMs == null) return null;
  return formatTimeLeftCompact(Math.max(0.001, (tickMs - startedAtMs) / 1000));
}
