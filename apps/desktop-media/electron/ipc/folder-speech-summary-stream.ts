import type { WebContents } from "electron";
import { ipcMain } from "electron";
import {
  IPC_CHANNELS,
  type FolderSpeechSummaryStreamEvent,
  type FolderSpeechSummaryStreamRowSpec,
} from "../../src/shared/ipc";
import { getFolderSpeechCoverage } from "../db/folder-ai-coverage";
import { readFolderChildren } from "../fs-media";
import {
  buildFolderFaceSummaryStreamSpecs,
  faceSummaryRowsToCompute,
  parseFolderFaceSummaryStreamScope,
  streamFaceSummaryProcessingOrder,
} from "./folder-face-summary-stream";

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

const activeJobs = new Map<string, { cancelled: boolean }>();

function sendProgress(sender: WebContents, payload: FolderSpeechSummaryStreamEvent): void {
  sender.send(IPC_CHANNELS.folderSpeechSummaryProgress, payload);
}

function runSpeechSummaryStream(
  sender: WebContents,
  jobId: string,
  specs: FolderSpeechSummaryStreamRowSpec[],
): void {
  void (async () => {
    try {
      const orderedSpecs = streamFaceSummaryProcessingOrder(specs);
      for (const spec of orderedSpecs) {
        const job = activeJobs.get(jobId);
        if (!job || job.cancelled) {
          sendProgress(sender, { kind: "error", jobId, message: "cancelled" });
          return;
        }
        const speech = getFolderSpeechCoverage({
          folderPath: spec.folderPath,
          recursive: spec.recursive,
        });
        sendProgress(sender, { kind: "row", jobId, rowId: spec.rowId, speech });
        await yieldToEventLoop();
      }
      sendProgress(sender, { kind: "done", jobId });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Speech summary stream failed";
      sendProgress(sender, { kind: "error", jobId, message });
    } finally {
      activeJobs.delete(jobId);
    }
  })();
}

export function registerFolderSpeechSummaryStreamHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.startFolderSpeechSummaryStream,
    async (event, folderPath: unknown, jobId: unknown, scope: unknown) => {
      const wid = typeof jobId === "string" && jobId.trim().length > 0 ? jobId.trim() : "";
      const normalized = typeof folderPath === "string" ? folderPath.trim() : "";

      if (!wid) {
        return { folderPath: normalized, jobId: "", rows: [] as FolderSpeechSummaryStreamRowSpec[] };
      }

      if (!normalized) {
        sendProgress(event.sender, { kind: "done", jobId: wid });
        return { folderPath: "", jobId: wid, rows: [] };
      }

      activeJobs.set(wid, { cancelled: false });
      const children = await readFolderChildren(normalized);
      const streamScope = parseFolderFaceSummaryStreamScope(scope);
      const rows = buildFolderFaceSummaryStreamSpecs(normalized, children);
      runSpeechSummaryStream(event.sender, wid, faceSummaryRowsToCompute(rows, streamScope));

      return { folderPath: normalized, jobId: wid, rows };
    },
  );

  ipcMain.handle(IPC_CHANNELS.cancelFolderSpeechSummaryStream, (_event, jobId: unknown) => {
    const wid = typeof jobId === "string" ? jobId.trim() : "";
    if (!wid) return false;
    const job = activeJobs.get(wid);
    if (!job) return false;
    job.cancelled = true;
    return true;
  });
}
