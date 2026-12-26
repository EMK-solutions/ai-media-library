import type { FolderAiCoverageReport, FolderAiPipelineCounts } from "./ipc";

/** The AI jobs that can count toward the folder status, in display order. The ids are those of `FolderSummaryCardId`. */
export const FOLDER_STATUS_JOBS = ["semantic", "face", "photo", "rotation", "speech", "geo"] as const;

export type FolderStatusJobId = (typeof FOLDER_STATUS_JOBS)[number];

export const DEFAULT_FOLDER_STATUS_JOBS: readonly FolderStatusJobId[] = ["semantic", "face", "photo"];

export interface JobProgress {
  done: number;
  failed: number;
  total: number;
}

/** Holds only the jobs that were asked for. A missing job is unknown, not finished. */
export type FolderStatusProgress = Partial<Record<FolderStatusJobId, JobProgress>>;

export type JobWorkStatus = "empty" | "notStarted" | "inProgress" | "failed" | "done";

/** `failed` means every file failed. A finished job with some failed files is `done`. */
export function jobWorkStatus({ done, failed, total }: JobProgress): JobWorkStatus {
  if (total <= 0) return "empty";
  const processed = Math.min(done + failed, total);
  if (processed === 0) return "notStarted";
  if (processed < total) return "inProgress";
  return done <= 0 ? "failed" : "done";
}

/**
 * Status of a folder from the jobs the user selected. A job without files (speech without videos) is skipped.
 * Null: the counts of a selected job are not known yet.
 */
export function folderWorkStatus(
  progress: FolderStatusProgress | undefined,
  jobs: readonly FolderStatusJobId[],
): JobWorkStatus | null {
  if (jobs.length === 0) return "empty";
  const applicable: JobWorkStatus[] = [];
  for (const job of jobs) {
    const jobProgress = progress?.[job];
    if (!jobProgress) return null;
    const status = jobWorkStatus(jobProgress);
    if (status !== "empty") applicable.push(status);
  }
  if (applicable.length === 0) return "empty";
  if (applicable.every((status) => status === "notStarted")) return "notStarted";
  if (applicable.some((status) => status === "notStarted" || status === "inProgress")) return "inProgress";
  return applicable.every((status) => status === "failed") ? "failed" : "done";
}

function progressFromPipeline(pipeline: FolderAiPipelineCounts): JobProgress {
  return { done: pipeline.doneCount, failed: pipeline.failedCount, total: pipeline.totalImages };
}

/** Geo-location counts files with GPS and their place. A place from the file path does not count. */
export function folderStatusProgressFromCoverage(coverage: FolderAiCoverageReport): Required<FolderStatusProgress> {
  const { doneCount, totalWithGps } = coverage.geo.locationDetails;
  return {
    semantic: progressFromPipeline(coverage.semantic),
    face: progressFromPipeline(coverage.face),
    photo: progressFromPipeline(coverage.photo),
    rotation: progressFromPipeline(coverage.rotation),
    speech: progressFromPipeline(coverage.speech),
    geo: { done: doneCount, failed: 0, total: totalWithGps },
  };
}

/**
 * Keeps the known jobs in the fixed order. An empty list stays empty: no job counts.
 * Without a stored list, `legacyPendingTint` (the color for open image analysis in older versions) decides:
 * green meant that image analysis does not matter. `gray` is an older name of green.
 */
export function sanitizeFolderStatusJobs(value: unknown, legacyPendingTint: unknown): FolderStatusJobId[] {
  if (Array.isArray(value)) {
    return FOLDER_STATUS_JOBS.filter((job) => value.includes(job));
  }
  const withoutPhoto = legacyPendingTint === "green" || legacyPendingTint === "gray";
  return DEFAULT_FOLDER_STATUS_JOBS.filter((job) => !(withoutPhoto && job === "photo"));
}

/** Adds or removes one job. The result is a new list in the fixed order, without duplicates. */
export function withFolderStatusJob(
  jobs: readonly FolderStatusJobId[],
  job: FolderStatusJobId,
  counts: boolean,
): FolderStatusJobId[] {
  return FOLDER_STATUS_JOBS.filter((candidate) => (candidate === job ? counts : jobs.includes(candidate)));
}
