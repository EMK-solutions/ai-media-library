import type { BundleState, JobState } from "../../shared/pipeline-types";

export interface RunningQueueProgressInput {
  state: JobState;
  processed: number;
  total: number | null;
  /** Matches the dock's existing "at least a sliver" rule for a running card. */
  minimumVisible: boolean;
}

/**
 * Primary bar percent for a pipeline queue card.
 * A running job never displays 100; that fill is reserved for a finished card.
 */
export function runningQueueProgressPercent(input: RunningQueueProgressInput): number {
  const ratioPercent =
    input.total != null && input.total > 0
      ? Math.min(100, Math.round((input.processed / input.total) * 100))
      : 0;
  let percent = ratioPercent;
  if (input.minimumVisible) {
    if (percent > 0 && percent < 2) percent = 2;
    if (percent === 0 && input.state === "running") percent = 2;
  }
  if (input.state === "running" && percent >= 100) return 99;
  return percent;
}

export function queueCardPrimaryPercent(input: {
  variant: "running" | "queued" | "recent";
  bundleState: BundleState;
  jobState: JobState;
  processed: number;
  total: number | null;
}): number {
  if (input.variant === "queued") return 0;
  if (input.variant === "recent" && input.bundleState !== "cancelled") return 100;
  return runningQueueProgressPercent({
    state: input.jobState,
    processed: input.processed,
    total: input.total,
    minimumVisible: input.variant === "running",
  });
}
