import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  FOLDER_FACE_SUMMARY_STREAM_ROW_IDS,
  folderFaceSummarySubfolderRowId,
  IPC_CHANNELS,
} from "../../src/shared/ipc";
import {
  buildFolderFaceSummaryStreamSpecs,
  faceSummaryRowsToCompute,
  registerFolderFaceSummaryStreamHandlers,
  streamFaceSummaryProcessingOrder,
} from "./folder-face-summary-stream";

describe("streamFaceSummaryProcessingOrder", () => {
  it("returns specs unchanged for single-folder layout", () => {
    const specs = buildFolderFaceSummaryStreamSpecs("C:\\photos", []);
    expect(streamFaceSummaryProcessingOrder(specs)).toEqual(specs);
  });

  it("runs direct-only row before recursive rollup when tree has subfolders", () => {
    const specs = buildFolderFaceSummaryStreamSpecs("C:\\photos", [
      { path: "C:\\photos\\a", name: "a" },
    ]);
    expect(specs.map((s) => s.rowId)).toEqual([
      FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedRecursive,
      FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedDirect,
      folderFaceSummarySubfolderRowId("C:\\photos\\a"),
    ]);
    const ordered = streamFaceSummaryProcessingOrder(specs);
    expect(ordered.map((s) => s.rowId)).toEqual([
      FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedDirect,
      FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedRecursive,
      folderFaceSummarySubfolderRowId("C:\\photos\\a"),
    ]);
  });
});

describe("faceSummaryRowsToCompute", () => {
  const rows = buildFolderFaceSummaryStreamSpecs("C:\\photos", [
    { path: "C:\\photos\\a", name: "a" },
  ]);

  it("skips subfolder statistics until that section is opened", () => {
    expect(faceSummaryRowsToCompute(rows, "selected").map((row) => row.rowId)).toEqual([
      FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedRecursive,
      FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedDirect,
    ]);
  });

  it("computes only subfolder rows when that section is expanded", () => {
    expect(faceSummaryRowsToCompute(rows, "subfolders").map((row) => row.rowId)).toEqual([
      folderFaceSummarySubfolderRowId("C:\\photos\\a"),
    ]);
  });
});

describe("buildFolderFaceSummaryStreamSpecs", () => {
  it("uses single-folder row when there are no children", () => {
    expect(buildFolderFaceSummaryStreamSpecs("C:\\photos", [])).toEqual([
      {
        rowId: FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.singleFolder,
        folderPath: "C:\\photos",
        name: "",
        recursive: false,
      },
    ]);
  });

  it("adds recursive, direct, then each subfolder when children exist", () => {
    const rows = buildFolderFaceSummaryStreamSpecs("C:\\photos", [
      { path: "C:\\photos\\vacation", name: "vacation" },
    ]);
    expect(rows).toEqual([
      {
        rowId: FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedRecursive,
        folderPath: "C:\\photos",
        name: "",
        recursive: true,
      },
      {
        rowId: FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedDirect,
        folderPath: "C:\\photos",
        name: "",
        recursive: false,
      },
      {
        rowId: folderFaceSummarySubfolderRowId("C:\\photos\\vacation"),
        folderPath: "C:\\photos\\vacation",
        name: "vacation",
        recursive: true,
      },
    ]);
  });
});

type IpcHandler = (event: { sender: { send: ReturnType<typeof vi.fn> } }, ...args: unknown[]) => unknown;

interface StartedWorker {
  workerData: {
    cancelFlag: SharedArrayBuffer;
    specs: Array<{ rowId: string }>;
    includeVideosInFaceCoverage: boolean;
  };
  emit: (event: string, payload?: unknown) => void;
}

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, IpcHandler>(),
  workers: [] as StartedWorker[],
}));

vi.mock("node:worker_threads", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { EventEmitter } = require("node:events") as typeof import("node:events");
  class FakeWorker extends EventEmitter {
    constructor(_filename: string, options: { workerData: StartedWorker["workerData"] }) {
      super();
      mocks.workers.push({
        workerData: options.workerData,
        emit: (event: string, payload?: unknown) => {
          this.emit(event, payload);
        },
      });
    }
  }
  return { Worker: FakeWorker };
});

vi.mock("electron", () => ({
  ipcMain: {
    handle: vi.fn((channel: string, handler: IpcHandler) => {
      mocks.handlers.set(channel, handler);
    }),
  },
}));

vi.mock("../fs-media", () => ({
  readFolderChildren: vi.fn(async () => []),
}));

vi.mock("../db/client", () => ({
  getDesktopDatabase: () => ({ name: "C:\\library\\desktop-media.db" }),
}));

describe("registerFolderFaceSummaryStreamHandlers", () => {
  beforeEach(() => {
    mocks.handlers.clear();
    mocks.workers.length = 0;
    registerFolderFaceSummaryStreamHandlers();
  });

  it("emits coverage before the face summary, then done", async () => {
    const send = vi.fn();
    const start = mocks.handlers.get(IPC_CHANNELS.startFolderFaceSummaryStream);
    const ret = (await start?.({ sender: { send } }, "C:\\photos", "job-a")) as {
      rows: Array<{ rowId: string }>;
      jobId: string;
    };

    expect(ret.jobId).toBe("job-a");
    expect(ret.rows).toHaveLength(1);
    expect(mocks.workers).toHaveLength(1);
    const rowId = ret.rows[0]?.rowId ?? "";
    const worker = mocks.workers[0];
    expect(worker).toBeDefined();
    worker?.emit("message", { kind: "coverage", rowId, coverage: { totalImages: 12 } });
    worker?.emit("message", { kind: "summary", rowId, summary: { detectedFaces: 3 } });
    worker?.emit("message", { kind: "done" });

    const payloads = send.mock.calls.map((call) => call[1]) as Array<{ kind: string; jobId: string }>;
    expect(payloads.map((payload) => payload.kind)).toEqual(["coverage", "summary", "done"]);
    expect(payloads.every((payload) => payload.jobId === "job-a")).toBe(true);
  });

  it("sets the worker cancel flag when the dashboard is closed", async () => {
    const start = mocks.handlers.get(IPC_CHANNELS.startFolderFaceSummaryStream);
    const cancel = mocks.handlers.get(IPC_CHANNELS.cancelFolderFaceSummaryStream);
    await start?.({ sender: { send: vi.fn() } }, "C:\\photos", "job-a");
    const flag = new Int32Array(mocks.workers[0]?.workerData.cancelFlag ?? new SharedArrayBuffer(4));
    const cancelled = await cancel?.({ sender: { send: vi.fn() } }, "job-a");
    expect(cancelled).toBe(true);
    expect(Atomics.load(flag, 0)).toBe(1);
  });

  it("cancel returns false for unknown job id", async () => {
    const cancel = mocks.handlers.get(IPC_CHANNELS.cancelFolderFaceSummaryStream);
    expect(cancel).toBeDefined();
    const ret = await cancel?.({ sender: { send: vi.fn() } }, "unknown-job-id");
    expect(ret).toBe(false);
  });
});
