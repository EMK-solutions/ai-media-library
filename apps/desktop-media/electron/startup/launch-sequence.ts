import {
  databaseStartupLogStage,
  databaseStartupStageLabel,
  type DatabaseStartupProgressEvent,
  type DatabaseStartupStage,
  type DatabaseStartupStageListener,
} from "../../src/shared/database-startup";
import { waitForReadyToShow, type LaunchWindow } from "./wait-for-ready-to-show";

export interface DesktopLaunchDeps {
  createMainWindow: () => LaunchWindow;
  registerIpcHandlers: () => void;
  /** Fast setup that must exist before the renderer can call IPC. */
  prepareRuntime?: () => void;
  installApplicationMenu: () => void;
  configureAutoUpdater: () => void;
  scheduleStartupUpdateCheck: () => void;
  initDatabase: (onStage: DatabaseStartupStageListener) => Promise<void>;
  emitDatabaseProgress: (event: DatabaseStartupProgressEvent) => void;
  startBackgroundServices: () => Promise<void>;
  onActivate: (handler: () => void) => void;
  hasVisibleWindows: () => boolean;
  waitForWindow?: (window: LaunchWindow) => Promise<void>;
  yieldToEventLoop?: () => Promise<void>;
  log?: (line: string) => void;
  now?: () => number;
}

function defaultLog(line: string): void {
  console.info(line);
}

function defaultYield(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Shows the main window before opening SQLite, then reports database stages.
 * Ollama, GPU detection, and face-model downloads run only after the database is ready.
 */
export async function runDesktopLaunch(deps: DesktopLaunchDeps): Promise<void> {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? defaultLog;
  const yieldToEventLoop = deps.yieldToEventLoop ?? defaultYield;
  const waitForWindow = deps.waitForWindow ?? waitForReadyToShow;
  const startedAt = now();

  const logStage = (stage: string): void => {
    log(`[startup] stage=${stage} elapsedMs=${now() - startedAt}`);
  };

  const window = deps.createMainWindow();
  logStage("window");
  deps.registerIpcHandlers();
  logStage("ipc");
  deps.prepareRuntime?.();
  await waitForWindow(window);
  window.show();
  await yieldToEventLoop();

  try {
    await deps.initDatabase(async (stage) => {
      emitStage(deps, logStage, stage);
      if (stage !== "ready") {
        await yieldToEventLoop();
      }
    });
  } catch (error) {
    const message = errorMessage(error);
    deps.emitDatabaseProgress({
      stage: "failed",
      label: databaseStartupStageLabel("failed"),
      error: message,
    });
    log(`[startup] stage=failed elapsedMs=${now() - startedAt} error=${message}`);
    installShell(deps);
    return;
  }

  installShell(deps);
  void deps.startBackgroundServices().catch((error: unknown) => {
    log(`[startup] background services failed: ${errorMessage(error)}`);
  });
}

function emitStage(
  deps: DesktopLaunchDeps,
  logStage: (stage: string) => void,
  stage: DatabaseStartupStage,
): void {
  deps.emitDatabaseProgress({
    stage,
    label: databaseStartupStageLabel(stage),
  });
  logStage(databaseStartupLogStage(stage));
}

function installShell(deps: DesktopLaunchDeps): void {
  deps.configureAutoUpdater();
  deps.installApplicationMenu();
  deps.scheduleStartupUpdateCheck();
  deps.onActivate(() => {
    if (!deps.hasVisibleWindows()) {
      deps.createMainWindow();
    }
  });
}
