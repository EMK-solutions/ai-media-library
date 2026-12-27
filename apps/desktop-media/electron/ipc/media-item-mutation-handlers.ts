import { app, ipcMain } from "electron";
import { IPC_CHANNELS, type SetMediaItemStarRatingRequest } from "../../src/shared/ipc";
import { updateMediaItemStarRatingInDb } from "../db/media-item-star-rating-update";
import { DEFAULT_LIBRARY_ID } from "../db/folder-analysis-status";
import { beginUserFileWrite } from "../lib/user-file-writes";
import { readSettings } from "../storage";
import { writeStarRatingIntoFile } from "./star-rating-file-write";

export function registerMediaItemMutationHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.setMediaItemStarRating,
    async (_event, request: SetMediaItemStarRatingRequest) => {
      const sourcePath = typeof request?.sourcePath === "string" ? request.sourcePath.trim() : "";
      const starRating =
        typeof request?.starRating === "number" && Number.isFinite(request.starRating)
          ? Math.round(request.starRating)
          : Number.NaN;

      if (!sourcePath) {
        return { success: false, error: "sourcePath is required." };
      }
      if (!Number.isInteger(starRating) || starRating < 0 || starRating > 5) {
        return { success: false, error: "starRating must be an integer from 0 to 5." };
      }

      const endFileWrite = beginUserFileWrite();
      if (!endFileWrite) {
        return { success: false, error: "The app is restarting." };
      }
      let writeContinues = false;
      try {
        const libraryId = DEFAULT_LIBRARY_ID;
        const updated = await updateMediaItemStarRatingInDb({
          sourcePath,
          starRating,
          libraryId,
        });

        if (!updated.ok) {
          return { success: false, error: updated.error };
        }

        const metadata = updated.metadata;

        const settings = await readSettings(app.getPath("userData"));
        const e2eAwait = process.env.EMK_E2E_RUN_PIPELINES_UI === "1";
        if (!settings.folderScanning.writeEmbeddedMetadataOnUserEdit) {
          let writeLog: string | undefined;
          if (e2eAwait) {
            try {
              const fs = await import("node:fs/promises");
              const p = await import("node:path");
              const logPath = p.join(app.getPath("userData"), "settings-writes.log");
              writeLog = await fs.readFile(logPath, "utf-8");
            } catch {
              writeLog = "(no log)";
            }
          }
          return {
            success: true,
            metadata,
            embeddedWrite: {
              attempted: false,
              skippedReason: "off",
              awaited: false,
              ...(writeLog ? { e2eWriteLog: writeLog } : {}),
            },
          };
        }

        const runEmbeddedWrite = async (): Promise<void> => {
          try {
            await writeStarRatingIntoFile(updated.metadata.sourcePath, starRating, libraryId);
          } catch (err) {
            console.warn(
              `[star-rating] background file write failed for ${sourcePath}:`,
              err instanceof Error ? err.message : err,
            );
            if (e2eAwait) {
              throw err;
            }
          }
        };
        // In Playwright, await so rapid successive rating changes cannot race ExifTool.
        // In production, keep fire-and-forget so the grid updates immediately.
        if (e2eAwait) {
          await runEmbeddedWrite();
          return {
            success: true,
            metadata,
            embeddedWrite: { attempted: true, awaited: true },
          };
        }
        writeContinues = true;
        void runEmbeddedWrite().finally(endFileWrite);
        return {
          success: true,
          metadata,
          embeddedWrite: { attempted: true, awaited: false },
        };
      } finally {
        if (!writeContinues) endFileWrite();
      }
    },
  );
}
