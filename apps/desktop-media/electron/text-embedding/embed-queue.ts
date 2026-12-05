export interface EmbedJob {
  caller: Promise<number[]>;
  /** Settles when the model call finishes, including after the caller was cancelled. */
  worker: Promise<void>;
}

const CANCELLED = "Text embedding cancelled";

/**
 * Cancel rejects the caller and leaves the model call running.
 * The worker promise is what the next embed waits on, so two native calls never overlap.
 */
export function beginEmbedJob(
  text: string,
  signal: AbortSignal | undefined,
  start: (text: string) => Promise<number[]>,
): EmbedJob {
  if (signal?.aborted) {
    const caller = Promise.reject(new Error(CANCELLED));
    void caller.catch(() => undefined);
    return { caller, worker: Promise.resolve() };
  }
  const workerDone = start(text);
  const caller = new Promise<number[]>((resolve, reject) => {
    let settled = false;
    const finish = (settle: () => void): void => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      settle();
    };
    const onAbort = (): void => finish(() => reject(new Error(CANCELLED)));
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
    workerDone.then(
      (vector) => finish(() => resolve(vector)),
      (error: unknown) => finish(() => reject(error instanceof Error ? error : new Error("Text embedding failed"))),
    );
  });
  return { caller, worker: workerDone.then(() => undefined, () => undefined) };
}

export function enqueueEmbedJob(
  previous: Promise<void>,
  text: string,
  signal: AbortSignal | undefined,
  start: (text: string) => Promise<number[]>,
): { caller: Promise<number[]>; chain: Promise<void> } {
  const started = previous.then(() => beginEmbedJob(text, signal, start));
  return {
    caller: started.then((job) => job.caller),
    chain: started.then((job) => job.worker, () => undefined),
  };
}
