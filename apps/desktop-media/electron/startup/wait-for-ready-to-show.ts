export interface LaunchWindow {
  show: () => void;
  once: (event: "ready-to-show", listener: () => void) => void;
}

const DEFAULT_READY_TIMEOUT_MS = 15_000;

/**
 * Resolves when the renderer has painted, or when `timeoutMs` elapses.
 * A hung load must not block database startup forever.
 */
export function waitForReadyToShow(
  window: LaunchWindow,
  timeoutMs: number = DEFAULT_READY_TIMEOUT_MS,
): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(finish, timeoutMs);
    function finish(): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    }
    window.once("ready-to-show", finish);
  });
}
