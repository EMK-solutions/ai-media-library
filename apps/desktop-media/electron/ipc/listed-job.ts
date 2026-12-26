import { randomUUID } from "node:crypto";
import { runningJobs } from "./state";
import type { RunningAnalysisJob } from "./types";

/**
 * Runs AI work that has no progress of its own as a job. So a library switch and the deletion of folder
 * records list it, stop it and wait for its end. Without that, it could write a result for a file whose
 * records were just deleted. The work must check `signal` before it saves something.
 * `null` when it was stopped, because that is no error.
 */
export async function runAsListedJob<T>(
  kind: RunningAnalysisJob["kind"],
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T | null> {
  const jobId = randomUUID();
  const controller = new AbortController();
  runningJobs.set(jobId, { kind, cancelled: false, controllers: new Set([controller]) });
  try {
    return await work(controller.signal);
  } catch (error) {
    if (controller.signal.aborted) return null;
    throw error;
  } finally {
    runningJobs.delete(jobId);
  }
}
