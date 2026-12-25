import type { BundleView, JobView, PipelineQueueSnapshot } from "../../src/shared/pipeline-types";
import type { VisualLibrary } from "./visual-library";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

function job(folderPath: string, values: Pick<JobView, "jobId" | "pipelineId" | "state"> & Partial<JobView>): JobView {
  return {
    params: { folderPath, recursive: true },
    progress: { phase: null, processed: 0, total: null, message: null, details: null, lastUpdatedAt: Date.now() },
    error: null,
    startedAt: null,
    finishedAt: null,
    ...values,
  };
}

function queuedBundle(bundleId: string, displayName: string, queuedJob: JobView): BundleView {
  return {
    bundleId,
    displayName,
    state: "queued",
    jobs: [queuedJob],
    enqueuedAt: Date.now(),
    startedAt: null,
    finishedAt: null,
  };
}

/** One running, two queued and one failed bundle. */
export function dockStatesSnapshot(library: VisualLibrary): PipelineQueueSnapshot {
  const now = Date.now();
  // Half a minute away from the next full minute, so both times on the card stay the same while the
  // screen settles: running 13min, 25min left.
  const startedAt = now - 12.5 * MINUTE;
  const speech = job(library.root, {
    jobId: "visual-speech-job",
    pipelineId: "video-speech-to-text",
    state: "running",
    startedAt,
    progress: {
      phase: "transcribing",
      processed: 4,
      total: 11,
      message: null,
      details: {
        currentFile: "Birthday at the lake.mp4",
        speechStep: "transcribe",
        processedMediaSec: 1_800,
        totalMediaSec: 5_328,
        speechRateStartedAt: startedAt,
        failed: 0,
        withoutVoice: 1,
      },
      lastUpdatedAt: now,
    },
  });
  const failedAt = now - 20 * MINUTE;
  return {
    running: [
      {
        bundleId: "visual-speech",
        displayName: `Video speech to text — ${library.root}`,
        state: "running",
        jobs: [speech],
        enqueuedAt: startedAt,
        startedAt,
        finishedAt: null,
      },
    ],
    queued: [
      queuedBundle(
        "visual-faces",
        `Face detection — ${library.inProgress}`,
        job(library.inProgress, { jobId: "visual-faces-job", pipelineId: "face-detection", state: "pending" }),
      ),
      queuedBundle(
        "visual-analysis",
        `Analysis and data extraction — ${library.photoWaiting}`,
        job(library.photoWaiting, { jobId: "visual-analysis-job", pipelineId: "photo-analysis", state: "pending" }),
      ),
    ],
    recent: [
      {
        bundleId: "visual-index",
        displayName: `Semantic index — ${library.failed}`,
        state: "failed",
        jobs: [
          job(library.failed, {
            jobId: "visual-index-job",
            pipelineId: "semantic-index",
            state: "failed",
            error: "The search model could not be loaded: not enough free memory",
            startedAt: failedAt,
            finishedAt: failedAt + 40 * SECOND,
            progress: {
              phase: "indexing",
              processed: 37,
              total: 148,
              message: null,
              details: null,
              lastUpdatedAt: failedAt,
            },
          }),
        ],
        enqueuedAt: failedAt,
        startedAt: failedAt,
        finishedAt: failedAt + 40 * SECOND,
      },
    ],
  };
}

/** Ended jobs only: failed, stopped by the user, and done. The dock shows three of them. */
export function dockEndedSnapshot(library: VisualLibrary): PipelineQueueSnapshot {
  const failed = dockStatesSnapshot(library).recent[0]!;
  const ended = (
    bundleId: string,
    displayName: string,
    state: "cancelled" | "succeeded",
    values: Pick<JobView, "pipelineId"> & { processed: number },
  ): BundleView => ({
    ...failed,
    bundleId,
    displayName,
    state,
    jobs: [
      job(library.done, {
        jobId: `${bundleId}-job`,
        pipelineId: values.pipelineId,
        state,
        startedAt: failed.startedAt,
        finishedAt: failed.finishedAt,
        progress: { ...failed.jobs[0]!.progress, phase: null, processed: values.processed, total: 148 },
      }),
    ],
  });
  return {
    running: [],
    queued: [],
    recent: [
      failed,
      ended("visual-stopped", `Analysis and data extraction — ${library.photoWaiting}`, "cancelled", {
        pipelineId: "photo-analysis",
        processed: 40,
      }),
      ended("visual-done", `Face detection — ${library.done}`, "succeeded", { pipelineId: "face-detection", processed: 148 }),
    ],
  };
}
