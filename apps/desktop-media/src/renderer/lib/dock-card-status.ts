import { pipelineModelDownloadTitle } from "../../shared/ai-model-download-labels";
import type { BundleState, BundleView } from "../../shared/pipeline-types";
import { failedFileCount } from "./pipeline-queue-progress-stats";
import type { WorkStatus } from "./work-status";

export interface FileCounts {
  failed: number;
  total: number;
}

function everyFileFailed({ failed, total }: FileCounts): boolean {
  return total > 0 && failed >= total;
}

/**
 * Color of a card in the progress dock. Red means that the job itself failed (`jobError`) or that every file
 * failed. Some failed files keep the card green, the red count beside it tells about them. A job that stopped
 * early needs attention, because work is left.
 */
export function dockCardStatus(card: {
  running: boolean;
  /** Error of the job itself, not of single files. */
  jobError: string | null | undefined;
  stoppedEarly: boolean;
  /** Left out by jobs that do not work on files. */
  files?: FileCounts;
}): WorkStatus {
  if (card.running) return "inProgress";
  if (card.jobError || (card.files && everyFileFailed(card.files))) return "failed";
  return card.stoppedEarly ? "attention" : "done";
}

const BUNDLE_STATUS: Record<BundleState, WorkStatus> = {
  queued: "notStarted",
  running: "inProgress",
  succeeded: "done",
  failed: "failed",
  cancelled: "attention",
  partial: "attention",
};

/** A model download counts in percent, so it says nothing about files. */
function bundleFileCounts(bundle: BundleView): FileCounts {
  const fileJobs = bundle.jobs.filter((job) => pipelineModelDownloadTitle(job.pipelineId) === null);
  return {
    failed: fileJobs.reduce((sum, job) => sum + failedFileCount(job), 0),
    total: fileJobs.reduce((sum, job) => sum + (job.progress.total ?? 0), 0),
  };
}

/** The scheduler reports a job as succeeded also when none of its files could be processed. */
export function bundleWorkStatus(bundle: BundleView): WorkStatus {
  if (bundle.state === "succeeded" && everyFileFailed(bundleFileCounts(bundle))) return "failed";
  return BUNDLE_STATUS[bundle.state];
}
