import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface TestJob {
  cancelled: boolean;
  [key: string]: unknown;
}
interface TestBundle {
  bundleId: string;
  displayName: string;
  state: "running" | "queued";
  jobs: Array<{ jobId: string }>;
}

const mocks = vi.hoisted(() => ({
  snapshot: { running: [] as unknown[], queued: [] as unknown[], recent: [] as unknown[] },
  clearQueue: vi.fn(),
  tv: { active: false },
  stopTv: vi.fn(),
}));

vi.mock("../ipc/state", () => ({
  runningJobs: new Map(),
  runningFaceClusteringJobs: new Map(),
  runningFaceDetectionJobs: new Map(),
  runningMetadataScanJobs: new Map(),
  runningPathAnalysisJobs: new Map(),
  runningImageRotationJobs: new Map(),
  semanticIndexJobRef: { current: null },
}));
vi.mock("../ipc/tv-broadcast-handlers", () => ({ stopTvBroadcastAndNotify: mocks.stopTv }));
vi.mock("../tv-broadcast-server", () => ({ getTvBroadcastStatus: () => ({ active: mocks.tv.active }) }));
vi.mock("../pipelines/pipeline-scheduler", () => ({
  pipelineScheduler: { getSnapshot: () => mocks.snapshot, clearQueue: mocks.clearQueue },
}));

import * as state from "../ipc/state";
import { listRunningWork, stopRunningJobs, stopRunningWork } from "./running-work";

const jobMaps = {
  runningJobs: state.runningJobs,
  runningFaceClusteringJobs: state.runningFaceClusteringJobs,
  runningMetadataScanJobs: state.runningMetadataScanJobs,
  runningPathAnalysisJobs: state.runningPathAnalysisJobs,
  runningImageRotationJobs: state.runningImageRotationJobs,
} as unknown as Record<string, Map<string, TestJob>>;
const indexRef = state.semanticIndexJobRef as unknown as { current: TestJob | null };

function bundle(bundleId: string, bundleState: TestBundle["state"], jobIds: string[]): TestBundle {
  return {
    bundleId,
    displayName: `Bundle ${bundleId}`,
    state: bundleState,
    jobs: jobIds.map((jobId) => ({ jobId })),
  };
}

/** Adds a job that ends shortly after it was cancelled, like the real ones. */
function addJob(mapName: string, id: string, fields: Record<string, unknown> = {}, onEnd?: () => void): TestJob {
  const map = jobMaps[mapName]!;
  let cancelled = false;
  const job: TestJob = {
    ...fields,
    get cancelled(): boolean {
      return cancelled;
    },
    set cancelled(value: boolean) {
      if (value && !cancelled) {
        setTimeout(() => {
          map.delete(id);
          onEnd?.();
        }, 50);
      }
      cancelled = value;
    },
  };
  map.set(id, job);
  return job;
}

async function stopWithin(timeoutMs: number): Promise<boolean> {
  const stopping = stopRunningWork(timeoutMs);
  await vi.advanceTimersByTimeAsync(timeoutMs);
  return stopping;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const map of Object.values(jobMaps)) map.clear();
  indexRef.current = null;
  mocks.snapshot = { running: [], queued: [], recent: [] };
  mocks.tv.active = false;
  mocks.clearQueue.mockReset().mockImplementation(() => {
    mocks.snapshot = { running: [], queued: [], recent: [] };
  });
  mocks.stopTv.mockReset().mockImplementation(async () => {
    mocks.tv.active = false;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("listRunningWork", () => {
  it("is empty when nothing runs", () => {
    expect(listRunningWork()).toEqual([]);
  });

  it("lists running and queued bundles by name", () => {
    mocks.snapshot = {
      running: [bundle("a", "running", ["1"])],
      queued: [bundle("b", "queued", ["2"])],
      recent: [bundle("c", "running", ["3"])],
    };
    expect(listRunningWork()).toEqual([
      { id: "a", kind: "job", label: "Bundle a", state: "running" },
      { id: "b", kind: "job", label: "Bundle b", state: "queued" },
    ]);
  });

  it.each([
    ["runningMetadataScanJobs", { triggerSource: "manual" }, "Scan folder metadata"],
    ["runningPathAnalysisJobs", {}, "Extract context from folder paths"],
    ["runningFaceClusteringJobs", {}, "Group faces by similarity"],
    ["runningJobs", { kind: "photo" }, "Analyze photos"],
    ["runningJobs", { kind: "face-detection" }, "Detect faces"],
    ["runningJobs", { kind: "face-embedding" }, "Compute face embeddings"],
    ["runningImageRotationJobs", {}, "Detect wrongly rotated images"],
  ])("lists a job of %s %j", (mapName, fields, label) => {
    addJob(mapName, "job", fields);
    expect(listRunningWork()).toEqual([{ id: "job", kind: "job", label, state: "running" }]);
  });

  it("lists the search index job and the TV broadcast", () => {
    indexRef.current = { jobId: "index", cancelled: false, controllers: new Set() };
    mocks.tv.active = true;
    expect(listRunningWork()).toEqual([
      { id: "index", kind: "job", label: "Build AI search index", state: "running" },
      { id: "tv-broadcast", kind: "tv-broadcast", label: "TV broadcast", state: "running" },
    ]);
  });

  it("lists a folder scan of the scheduler once", () => {
    mocks.snapshot.running = [bundle("a", "running", ["scan"])];
    addJob("runningMetadataScanJobs", "scan", { triggerSource: "manual" });
    expect(listRunningWork().map((item) => item.id)).toEqual(["a"]);
  });

  it("leaves out automatic scans", () => {
    addJob("runningMetadataScanJobs", "scan", { triggerSource: "auto" });
    expect(listRunningWork()).toEqual([]);
  });
});

describe("stopRunningWork", () => {
  it("is done at once when nothing runs", async () => {
    await expect(stopRunningWork(1000)).resolves.toBe(true);
    expect(mocks.stopTv).not.toHaveBeenCalled();
  });

  it.each(Object.keys(jobMaps))("cancels the jobs of %s", async (mapName) => {
    const job = addJob(mapName, "job", { triggerSource: "auto", controllers: new Set() });
    await expect(stopWithin(1000)).resolves.toBe(true);
    expect(job.cancelled).toBe(true);
  });

  it("clears the scheduler and stops the TV broadcast once", async () => {
    mocks.snapshot.running = [bundle("a", "running", ["1"])];
    mocks.tv.active = true;
    addJob("runningFaceClusteringJobs", "job");
    await expect(stopWithin(1000)).resolves.toBe(true);
    expect(mocks.clearQueue).toHaveBeenCalled();
    expect(mocks.stopTv).toHaveBeenCalledTimes(1);
  });

  it("aborts all controllers", async () => {
    const [item, warmup, index] = [new AbortController(), new AbortController(), new AbortController()];
    addJob("runningJobs", "job", { kind: "photo", controllers: new Set([item]), warmupController: warmup });
    indexRef.current = { jobId: "index", cancelled: false, controllers: new Set([index]) };
    index.signal.addEventListener("abort", () => {
      indexRef.current = null;
    });

    await expect(stopWithin(1000)).resolves.toBe(true);
    expect([item, warmup, index].map((controller) => controller.signal.aborted)).toEqual([true, true, true]);
  });

  it("also cancels a job that starts during the stop", async () => {
    let next: TestJob | undefined;
    addJob("runningPathAnalysisJobs", "first", {}, () => {
      next = addJob("runningFaceClusteringJobs", "second");
    });
    await expect(stopWithin(1000)).resolves.toBe(true);
    expect(next?.cancelled).toBe(true);
  });

  it("gives false for a job that never ends", async () => {
    jobMaps.runningFaceClusteringJobs!.set("job", { cancelled: false });
    await expect(stopWithin(1000)).resolves.toBe(false);
  });

  it("does not throw or keep jobs running when the TV broadcast cannot be stopped", async () => {
    mocks.tv.active = true;
    mocks.stopTv.mockRejectedValue(new Error("busy"));
    const job = addJob("runningFaceClusteringJobs", "job");
    await expect(stopWithin(1000)).resolves.toBe(false);
    expect(job.cancelled).toBe(true);
  });

  it("does not wait longer than allowed for the TV broadcast", async () => {
    mocks.tv.active = true;
    mocks.stopTv.mockReturnValue(new Promise(() => undefined));
    await expect(stopWithin(1000)).resolves.toBe(false);
  });

  it("does not throw when the scheduler fails, and still cancels the other jobs", async () => {
    mocks.clearQueue.mockImplementation(() => {
      throw new Error("listener failed");
    });
    const job = addJob("runningFaceClusteringJobs", "job");
    await expect(stopWithin(1000)).resolves.toBe(false);
    expect(job.cancelled).toBe(true);
  });
});

describe("stopRunningJobs", () => {
  it("stops jobs and leaves the TV broadcast on", async () => {
    mocks.tv.active = true;
    mocks.snapshot.running = [bundle("a", "running", ["1"])];
    const job = addJob("runningMetadataScanJobs", "scan", { triggerSource: "auto" });
    const stopping = stopRunningJobs(1000);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(stopping).resolves.toBe(true);
    expect(job.cancelled).toBe(true);
    expect(mocks.clearQueue).toHaveBeenCalled();
    expect(mocks.stopTv).not.toHaveBeenCalled();
    expect(mocks.tv.active).toBe(true);
  });

  it("gives false for a job that does not end in time", async () => {
    jobMaps.runningFaceClusteringJobs!.set("job", { cancelled: false });
    const stopping = stopRunningJobs(1000);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(stopping).resolves.toBe(false);
  });
});
