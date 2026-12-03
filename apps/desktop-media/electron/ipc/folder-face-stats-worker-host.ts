import fs from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import type { WebContents } from "electron";
import type {
  FolderAiCoverageReport,
  FolderFaceSummary,
  FolderFaceSummaryStreamEvent,
  FolderFaceSummaryStreamRowSpec,
} from "../../src/shared/ipc";
import { IPC_CHANNELS } from "../../src/shared/ipc";
import { getDesktopDatabase } from "../db/client";

interface FaceStatsWorkerMessage {
  kind: "coverage" | "summary" | "done" | "error";
  rowId?: string;
  coverage?: FolderAiCoverageReport;
  summary?: FolderFaceSummary;
  message?: string;
}

interface ActiveFaceStatsJob {
  flag: Int32Array;
  worker: Worker;
}

const activeJobs = new Map<string, ActiveFaceStatsJob>();

/** Prefer a real file outside app.asar. Worker threads cannot always open asar paths. */
export function resolveFaceStatsWorkerScript(): string {
  const bundled = path.join(__dirname, "folder-face-stats-worker.js");
  const unpacked = bundled.replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`);
  if (unpacked !== bundled && fs.existsSync(unpacked)) return unpacked;
  return bundled;
}

function databasePath(): string {
  const database = getDesktopDatabase() as { name?: string };
  if (!database.name) {
    throw new Error("Desktop database path is unavailable.");
  }
  return database.name;
}

function sendProgress(sender: WebContents, payload: FolderFaceSummaryStreamEvent): void {
  if (typeof sender.isDestroyed === "function" && sender.isDestroyed()) return;
  sender.send(IPC_CHANNELS.folderFaceSummaryProgress, payload);
}

function forwardWorkerMessage(sender: WebContents, jobId: string, message: FaceStatsWorkerMessage): void {
  if (message.kind === "coverage" && message.rowId && message.coverage) {
    sendProgress(sender, { kind: "coverage", jobId, rowId: message.rowId, coverage: message.coverage });
    return;
  }
  if (message.kind === "summary" && message.rowId && message.summary) {
    sendProgress(sender, { kind: "summary", jobId, rowId: message.rowId, summary: message.summary });
    return;
  }
  if (message.kind === "done") {
    sendProgress(sender, { kind: "done", jobId });
    return;
  }
  if (message.kind === "error") {
    sendProgress(sender, { kind: "error", jobId, message: message.message ?? "Face summary stream failed" });
  }
}

export function startFolderFaceStatsJob(options: {
  sender: WebContents;
  jobId: string;
  specs: FolderFaceSummaryStreamRowSpec[];
  includeVideosInFaceCoverage: boolean;
}): void {
  const cancelFlag = new SharedArrayBuffer(4);
  const flag = new Int32Array(cancelFlag);
  const worker = new Worker(resolveFaceStatsWorkerScript(), {
    workerData: {
      dbPath: databasePath(),
      specs: options.specs,
      includeVideosInFaceCoverage: options.includeVideosInFaceCoverage,
      cancelFlag,
    },
  });
  activeJobs.set(options.jobId, { flag, worker });
  worker.on("message", (message: FaceStatsWorkerMessage) => {
    forwardWorkerMessage(options.sender, options.jobId, message);
  });
  worker.on("error", (error: Error) => {
    sendProgress(options.sender, { kind: "error", jobId: options.jobId, message: error.message });
  });
  worker.on("exit", () => {
    activeJobs.delete(options.jobId);
  });
}

export function cancelFolderFaceStatsJob(jobId: string): boolean {
  const job = activeJobs.get(jobId);
  if (!job) return false;
  Atomics.store(job.flag, 0, 1);
  return true;
}
