import type { RunningWorkItem } from "../../src/shared/library-profile-ipc";
import {
  runningFaceClusteringJobs,
  runningImageRotationJobs,
  runningJobs,
  runningMetadataScanJobs,
  runningPathAnalysisJobs,
  semanticIndexJobRef,
} from "../ipc/state";
import { stopTvBroadcastAndNotify } from "../ipc/tv-broadcast-handlers";
import type { RunningAnalysisJob } from "../ipc/types";
import { pipelineScheduler } from "../pipelines/pipeline-scheduler";
import { getTvBroadcastStatus } from "../tv-broadcast-server";

const POLL_INTERVAL_MS = 100;

const ANALYSIS_JOB_LABELS: Record<RunningAnalysisJob["kind"], string> = {
  photo: "Analyze photos",
  "face-detection": "Detect faces",
  "face-embedding": "Compute face embeddings",
};

/** Automatic folder scans are left out: they start again when the folder is opened. */
export function listRunningWork(): RunningWorkItem[] {
  const { running, queued } = pipelineScheduler.getSnapshot();
  const bundles = [...running, ...queued];
  // A folder scan of the scheduler is also in runningMetadataScanJobs, with the same job ID.
  const schedulerJobIds = new Set(bundles.flatMap((bundle) => bundle.jobs.map((job) => job.jobId)));

  const items: RunningWorkItem[] = bundles.map((bundle) => ({
    id: bundle.bundleId,
    kind: "job",
    label: bundle.displayName,
    state: bundle.state === "running" ? "running" : "queued",
  }));
  const addJob = (id: string, label: string): void => {
    items.push({ id, kind: "job", label, state: "running" });
  };

  for (const [jobId, job] of runningMetadataScanJobs) {
    if (job.triggerSource === "manual" && !schedulerJobIds.has(jobId)) addJob(jobId, "Scan folder metadata");
  }
  for (const jobId of runningPathAnalysisJobs.keys()) addJob(jobId, "Extract context from folder paths");
  for (const jobId of runningFaceClusteringJobs.keys()) addJob(jobId, "Group faces by similarity");
  for (const [jobId, job] of runningJobs) addJob(jobId, ANALYSIS_JOB_LABELS[job.kind]);
  for (const jobId of runningImageRotationJobs.keys()) addJob(jobId, "Detect wrongly rotated images");
  if (semanticIndexJobRef.current) addJob(semanticIndexJobRef.current.jobId, "Build AI search index");
  if (getTvBroadcastStatus().active) {
    items.push({ id: "tv-broadcast", kind: "tv-broadcast", label: "TV broadcast", state: "running" });
  }
  return items;
}

function cancelAllJobs(): void {
  const cancellableJobs = [
    runningMetadataScanJobs,
    runningPathAnalysisJobs,
    runningFaceClusteringJobs,
    runningImageRotationJobs,
  ];
  for (const jobs of cancellableJobs) {
    for (const job of jobs.values()) job.cancelled = true;
  }
  for (const job of runningJobs.values()) {
    job.cancelled = true;
    job.warmupController?.abort();
    job.controllers.forEach((controller) => controller.abort());
  }
  const indexJob = semanticIndexJobRef.current;
  if (indexJob) {
    indexJob.cancelled = true;
    indexJob.controllers.forEach((controller) => controller.abort());
  }
  // Last: it calls listeners, and an error in one must not keep the jobs above running.
  pipelineScheduler.clearQueue();
}

function hasActiveJobs(): boolean {
  const { running, queued } = pipelineScheduler.getSnapshot();
  return (
    running.length > 0 ||
    queued.length > 0 ||
    runningMetadataScanJobs.size > 0 ||
    runningPathAnalysisJobs.size > 0 ||
    runningFaceClusteringJobs.size > 0 ||
    runningJobs.size > 0 ||
    runningImageRotationJobs.size > 0 ||
    semanticIndexJobRef.current !== null
  );
}

async function stopTvBroadcastIfActive(): Promise<boolean> {
  try {
    if (getTvBroadcastStatus().active) await stopTvBroadcastAndNotify();
    return true;
  } catch (error) {
    console.error("[library-profiles] The TV broadcast could not be stopped:", error);
    return false;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Cancels again on every round, because a job can start when another one ends. */
async function stopAllJobs(deadline: number): Promise<boolean> {
  for (;;) {
    try {
      cancelAllJobs();
      if (!hasActiveJobs()) return true;
    } catch (error) {
      console.error("[library-profiles] Running work could not be stopped:", error);
    }
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) return false;
    await wait(Math.min(POLL_INTERVAL_MS, remainingMs));
  }
}

/** Stops everything except a TV broadcast. True when all jobs ended in time. Never throws. */
export async function stopRunningJobs(timeoutMs: number): Promise<boolean> {
  return stopAllJobs(Date.now() + timeoutMs);
}

/** True when all work ended in time. Never throws. */
export async function stopRunningWork(timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  const [tvStopped, jobsStopped] = await Promise.all([
    Promise.race([stopTvBroadcastIfActive(), wait(timeoutMs).then(() => false)]),
    stopAllJobs(deadline),
  ]);
  return tvStopped && jobsStopped;
}
