/** Long enough that a job does not load a broken model for each image, short enough to need no restart of the app. */
export const LOAD_RETRY_AFTER_MS = 60_000;

/** For optional models, which are skipped after a failed load. `failedAt` is null when the last load worked. */
export function mayLoadModel(failedAt: number | null): boolean {
  return failedAt === null || Date.now() - failedAt >= LOAD_RETRY_AFTER_MS;
}
