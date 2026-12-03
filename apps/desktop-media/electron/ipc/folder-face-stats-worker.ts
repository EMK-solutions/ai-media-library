import "./face-stats-worker-module-paths";
import path from "node:path";
import { createRequire } from "node:module";
import { parentPort, workerData } from "node:worker_threads";
import type { FolderFaceSummaryStreamRowSpec } from "../../src/shared/ipc";
import { FACE_STREAM_CANCELLED_FUNCTION, type FaceStatsSql } from "../db/face-stream-cancel-sql";
import { faceStatsFailureMessage, runFaceTabStats } from "../db/folder-face-tab-stats-runner";

interface FaceStatsWorkerData {
  dbPath: string;
  specs: FolderFaceSummaryStreamRowSpec[];
  includeVideosInFaceCoverage: boolean;
  cancelFlag: SharedArrayBuffer;
}

interface ReadonlyDatabase extends FaceStatsSql {
  function(name: string, options: { deterministic: boolean }, fn: () => number): void;
  close(): void;
}

function readWorkerData(): FaceStatsWorkerData {
  const data = workerData as Partial<FaceStatsWorkerData> | null;
  if (
    !data ||
    typeof data.dbPath !== "string" ||
    !Array.isArray(data.specs) ||
    !(data.cancelFlag instanceof SharedArrayBuffer)
  ) {
    throw new Error("Face stats worker is missing its inputs.");
  }
  return {
    dbPath: data.dbPath,
    specs: data.specs,
    includeVideosInFaceCoverage: data.includeVideosInFaceCoverage === true,
    cancelFlag: data.cancelFlag,
  };
}

/** Resolve better-sqlite3 from the app bundle when this file runs unpacked beside app.asar. */
function openReadonlyDatabase(dbPath: string): ReadonlyDatabase {
  const origins = [__filename];
  if (typeof process.resourcesPath === "string" && process.resourcesPath.length > 0) {
    origins.push(path.join(process.resourcesPath, "app.asar", "package.json"));
  }
  let lastError: unknown = new Error("better-sqlite3 could not be loaded");
  for (const origin of origins) {
    try {
      const Database = createRequire(origin)("better-sqlite3") as new (
        filename: string,
        options: { readonly: boolean; fileMustExist: boolean },
      ) => ReadonlyDatabase;
      return new Database(dbPath, { readonly: true, fileMustExist: true });
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function post(message: unknown): void {
  parentPort?.postMessage(message);
}

function runWorker(): void {
  const input = readWorkerData();
  const flag = new Int32Array(input.cancelFlag);
  const cancelled = (): boolean => Atomics.load(flag, 0) !== 0;
  const db = openReadonlyDatabase(input.dbPath);
  db.function(FACE_STREAM_CANCELLED_FUNCTION, { deterministic: false }, () => {
    if (cancelled()) throw new Error("cancelled");
    return 0;
  });
  try {
    const outcome = runFaceTabStats({
      database: db,
      specs: input.specs,
      includeVideosInFaceCoverage: input.includeVideosInFaceCoverage,
      isCancelled: cancelled,
      onCoverage: (rowId, coverage) => post({ kind: "coverage", rowId, coverage }),
      onSummary: (rowId, summary) => post({ kind: "summary", rowId, summary }),
    });
    post(outcome === "cancelled" ? { kind: "error", message: "cancelled" } : { kind: "done" });
  } catch (error) {
    post({ kind: "error", message: faceStatsFailureMessage(error, cancelled()) });
  } finally {
    db.close();
  }
}

if (parentPort) {
  runWorker();
}
