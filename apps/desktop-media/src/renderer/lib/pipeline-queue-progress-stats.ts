import type { BundleState, BundleView, JobView, PipelineId } from "../../shared/pipeline-types";
import { formatFaceDetectionStatsText } from "./face-detection-progress-stats";
import { formatCount, formatCountRatio, progressClauseSeparator } from "./progress-stats-format";

/** Human-readable terminal bundle label for the pipeline queue dock. */
export function bundleTerminalStatusLabel(state: BundleState): string {
  switch (state) {
    case "succeeded":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    case "partial":
      return "Completed with errors";
    default:
      return state;
  }
}

/** First non-empty error from a failed job in the bundle (for dock failure details). */
export function failureMessageForBundle(bundle: BundleView): string | null {
  for (const job of bundle.jobs) {
    if (job.state !== "failed") continue;
    const trimmed = job.error?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

function isSpeechSearchModelPrepare(job: JobView): boolean {
  return job.pipelineId === "speech-search-index"
    && (job.progress.phase === "downloading" || job.progress.phase === "loading-cache" || job.progress.phase === "ready");
}

export function buildPipelineQueueStatsText(job: JobView): string {
  if (
    job.pipelineId === "speech-model-init"
    || job.pipelineId === "text-embedding-model-init"
    || isSpeechSearchModelPrepare(job)
  ) {
    const message = job.progress.message?.trim();
    if (message) return message;
  }
  if (job.pipelineId === "face-detection") {
    const faceText = buildFaceDetectionStatsText(
      job.progress.details,
      job.progress.processed,
      job.progress.total,
    );
    return `${faceText}${faceDetectionStatsSuffix(job)}`;
  }
  const countLabel = job.pipelineId === "speech-search-index" ? "Videos" : "Processed";
  const processed = job.progress.total != null
    ? formatCountRatio(job.progress.processed, job.progress.total)
    : `${formatCount(job.progress.processed)} / ?`;
  const extra = pipelineMetricText(job.pipelineId, job.progress.details);
  const skipped = numberDetail(job.progress.details, "skipped");
  const failed = failedCountForJob(job);
  return `${countLabel}: ${processed}${extra ? `${progressClauseSeparator}${extra}` : ""}${skipped > 0 ? `${progressClauseSeparator}Skipped: ${formatCount(skipped)}` : ""}${failed > 0 ? `${progressClauseSeparator}Failed: ${formatCount(failed)}` : ""}`;
}

export function buildFaceDetectionStatsText(
  details: unknown,
  processed: number,
  total: number | null,
): string {
  return formatFaceDetectionStatsText(details, processed, total);
}

/** Skipped and failed clauses, without the separator, so the dock can pad the pipe. */
export function faceDetectionExtraClauses(job: JobView): string[] {
  const skipped = numberDetail(job.progress.details, "skipped");
  const failed = failedCountForJob(job);
  const clauses: string[] = [];
  if (skipped > 0) clauses.push(`Skipped: ${formatCount(skipped)}`);
  if (failed > 0) clauses.push(`Failed: ${formatCount(failed)}`);
  return clauses;
}

/** Skipped and failed clauses shared by the face-detection string line. */
export function faceDetectionStatsSuffix(job: JobView): string {
  return faceDetectionExtraClauses(job).map((clause) => `${progressClauseSeparator}${clause}`).join("");
}

/** File name of the item a running job is working on, from `details.currentFile`. */
export function currentFileNameForJob(job: JobView): string | null {
  if (job.state !== "running") return null;
  const { processed, total } = job.progress;
  if (total != null && total > 0 && processed >= total) return null;
  const filePath = stringDetail(job.progress.details, "currentFile");
  if (!filePath) return null;
  return filePath.split(/[/\\]/).pop() || filePath;
}

function pipelineMetricText(pipelineId: PipelineId, details: unknown): string | null {
  if (pipelineId === "image-rotation-precheck") {
    return `Wrongly rotated: ${formatCount(numberDetail(details, "wronglyRotated"))}`;
  }
  if (pipelineId === "gps-geocode") {
    return `With GPS: ${formatCount(numberDetail(details, "geoDataUpdated"))}`;
  }
  if (pipelineId === "video-speech-to-text") {
    const withoutVoice = numberDetail(details, "withoutVoice");
    return withoutVoice > 0 ? `Without voice: ${formatCount(withoutVoice)}` : null;
  }
  return null;
}

function failedCountForJob(job: JobView): number {
  const detailedFailed = numberDetail(job.progress.details, "failed");
  if (detailedFailed > 0) return detailedFailed;
  return job.state === "failed" ? 1 : 0;
}

function numberDetail(details: unknown, key: string): number {
  if (typeof details !== "object" || details === null) return 0;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function stringDetail(details: unknown, key: string): string | null {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}
