import { randomUUID } from "node:crypto";
import { runningJobs } from "./state";
import type { RunningAnalysisJob } from "./types";

/**
 * Runs AI work that has no progress of its own as a job. So a library switch and the deletion of folder
 * records list it, stop it and wait for its end. Without that, it could write a result for a file whose
 * records were just deleted. The work must check `signal` before it saves something.
 */
export async function runAsListedJob<T>(
  kind: RunningAnalysisJob["kind"],
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const jobId = randomUUID();
  const controller = new AbortController();
  runningJobs.set(jobId, { kind, cancelled: false, controllers: new Set([controller]) });
  try {
    return await work(controller.signal);
  } catch (error) {
    throw controller.signal.aborted ? new Error("The work was stopped.") : error;
  } finally {
    runningJobs.delete(jobId);
  }
}
