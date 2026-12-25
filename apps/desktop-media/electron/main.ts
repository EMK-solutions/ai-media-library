import { app, BrowserWindow } from "electron";
import { APP_DISPLAY_NAME, APP_ID } from "./app-links";
import { resolveOnnxModelsPath, resolveSessionDataPath } from "./app-paths";
import { installApplicationMenu } from "./application-menu";
import { configureAutoUpdater, scheduleStartupUpdateCheck } from "./app-updater";
import { resolveInstalledUserDataPath } from "./install-config";
import { releaseAllPowerSave } from "./ipc/power-save-manager";
import { stopTvBroadcastOnQuit } from "./ipc/tv-broadcast-handlers";
import { exiftool } from "./lib/exiftool-runtime";
import { resolveActiveLibrary } from "./library-profiles/active-library";
import { emitDatabaseStartupProgress } from "./startup/database-startup-state";
import { initializeDesktopDatabaseForLaunch } from "./startup/initialize-database";
import { runDesktopLaunch } from "./startup/launch-sequence";
import { registerAllIpcHandlers } from "./startup/register-ipc-handlers";
import { startDesktopBackgroundServices } from "./startup/background-services";
import { setModelsDirectory } from "./native-face";
import { isVerboseElectronLogsEnabled } from "./verbose-electron-logs";
import { createMainWindow } from "./window";

const configuredUserDataPath = resolveInstalledUserDataPath();
if (configuredUserDataPath) {
  app.setPath("userData", configuredUserDataPath);
}
app.setPath("sessionData", resolveSessionDataPath(app));

app.setName(APP_DISPLAY_NAME);
if (process.platform === "win32") {
  app.setAppUserModelId(APP_ID);
}

// Not before setName: the default userData folder can depend on the app name.
// Nothing in our code reads userData earlier. A failure is kept for the startup overlay.
resolveActiveLibrary(app.getPath("userData"));

app.whenReady().then(() => {
  if (isVerboseElectronLogsEnabled()) {
    console.error(
      "[main] EMK_VERBOSE_ELECTRON_LOGS=1 — main diagnostics on stderr ([semantic-index], [semantic-search], …)",
    );
  }
  void runDesktopLaunch({
    createMainWindow: () => {
      const window = createMainWindow();
      return {
        show: () => {
          if (!window.isDestroyed()) window.show();
        },
        once: (event, listener) => {
          window.once(event, listener);
        },
      };
    },
    registerIpcHandlers: registerAllIpcHandlers,
    prepareRuntime: () => {
      setModelsDirectory(resolveOnnxModelsPath(app));
    },
    installApplicationMenu,
    configureAutoUpdater,
    scheduleStartupUpdateCheck,
    initDatabase: (onStage) => initializeDesktopDatabaseForLaunch(app.getPath("userData"), onStage),
    emitDatabaseProgress: emitDatabaseStartupProgress,
    startBackgroundServices: () => startDesktopBackgroundServices(app),
    onActivate: (handler) => {
      app.on("activate", handler);
    },
    hasVisibleWindows: () => BrowserWindow.getAllWindows().length > 0,
  });
});

app.on("before-quit", () => {
  releaseAllPowerSave();
  void stopTvBroadcastOnQuit();
  void exiftool.end();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
