/**
 * Tracks writes into the user's media files, so that a restart never cuts one.
 * Take a token before the first database change, so that a refused write leaves
 * the file and the database equal.
 */

let runningWrites = 0;
let isClosed = false;
const idleListeners = new Set<() => void>();

/** null when the app is about to restart. Call the result once, after the write and its database update. */
export function beginUserFileWrite(): (() => void) | null {
  if (isClosed) return null;
  runningWrites += 1;
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    runningWrites -= 1;
    if (runningWrites > 0) return;
    for (const listener of [...idleListeners]) listener();
  };
}

/** Does not refuse new writes. True when all running ones ended in time. */
export function waitForUserFileWrites(timeoutMs: number): Promise<boolean> {
  if (runningWrites === 0) return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = (endedInTime: boolean): void => {
      clearTimeout(timer);
      idleListeners.delete(onIdle);
      resolve(endedInTime);
    };
    const onIdle = (): void => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    idleListeners.add(onIdle);
  });
}

/** Refuses new writes. True when all running ones ended in time. */
export function closeUserFileWrites(timeoutMs: number): Promise<boolean> {
  isClosed = true;
  return waitForUserFileWrites(timeoutMs);
}

export function reopenUserFileWrites(): void {
  isClosed = false;
}
