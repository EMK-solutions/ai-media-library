import { isPathWithinParent } from "./is-path-within-parent";
import type { AiPipelineCompletionSignal } from "../stores/desktop-slice";

export interface FolderSummaryScanCompletion {
  changed: boolean;
  folderPath: string;
  foldersTouched: string[];
}

export function shouldRefreshFolderAiSummaryAfterScan(
  visibleFolderPath: string,
  completion: FolderSummaryScanCompletion | null,
): boolean {
  if (!completion?.changed) return false;
  const affectedPaths = [completion.folderPath, ...completion.foldersTouched];
  return affectedPaths.some(
    (affectedPath) =>
      isPathWithinParent(affectedPath, visibleFolderPath) ||
      isPathWithinParent(visibleFolderPath, affectedPath),
  );
}

export function shouldRefreshFolderAiSummaryAfterPipeline(
  visibleFolderPath: string,
  completion: AiPipelineCompletionSignal | null,
): boolean {
  if (!completion) return false;
  return (
    isPathWithinParent(completion.folderPath, visibleFolderPath) ||
    isPathWithinParent(visibleFolderPath, completion.folderPath)
  );
}

export interface FaceFilesCompleteJob {
  jobId?: string;
  pipelineId: string;
  state: string;
  params: unknown;
  details?: unknown;
  progress?: { details: unknown };
}

/** True once a still-running face-detection job has finished its file loop for this folder. */
export function shouldRefreshFolderAiSummaryForFaceFilesComplete(
  visibleFolderPath: string,
  job: FaceFilesCompleteJob,
): boolean {
  if (job.pipelineId !== "face-detection" || job.state !== "running") return false;
  if (!detailsFlag(jobDetails(job), "filesComplete")) return false;
  const folderPath = folderPathFromParams(job.params);
  if (!folderPath) return false;
  return (
    isPathWithinParent(folderPath, visibleFolderPath) ||
    isPathWithinParent(visibleFolderPath, folderPath)
  );
}

/** Job id to reload for, at most one running face-detection job whose files are done. */
export function faceFilesCompleteRefreshJobId(
  visibleFolderPath: string,
  bundles: ReadonlyArray<{ jobs: ReadonlyArray<FaceFilesCompleteJob> }>,
): string | null {
  for (const bundle of bundles) {
    for (const job of bundle.jobs) {
      if (!job.jobId) continue;
      if (shouldRefreshFolderAiSummaryForFaceFilesComplete(visibleFolderPath, job)) {
        return job.jobId;
      }
    }
  }
  return null;
}

function jobDetails(job: FaceFilesCompleteJob): unknown {
  return job.details !== undefined ? job.details : job.progress?.details;
}

function detailsFlag(details: unknown, key: string): boolean {
  return typeof details === "object" && details !== null && (details as Record<string, unknown>)[key] === true;
}

function folderPathFromParams(params: unknown): string | null {
  if (typeof params !== "object" || params === null) return null;
  const value = (params as { folderPath?: unknown }).folderPath;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}
