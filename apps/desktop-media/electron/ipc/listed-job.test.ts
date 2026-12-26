import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./state", () => ({
  runningJobs: new Map(),
  runningFaceClusteringJobs: new Map(),
  runningMetadataScanJobs: new Map(),
  runningPathAnalysisJobs: new Map(),
  runningImageRotationJobs: new Map(),
  semanticIndexJobRef: { current: null },
}));
vi.mock("./tv-broadcast-handlers", () => ({ stopTvBroadcastAndNotify: vi.fn() }));
vi.mock("../tv-broadcast-server", () => ({ getTvBroadcastStatus: () => ({ active: false }) }));
vi.mock("../pipelines/pipeline-scheduler", () => ({
  pipelineScheduler: { getSnapshot: () => ({ running: [], queued: [], recent: [] }), clearQueue: vi.fn() },
}));

import { listRunningWork, stopRunningJobs } from "../library-profiles/running-work";
import { runAsListedJob } from "./listed-job";

describe("runAsListedJob", () => {
  afterEach(() => vi.useRealTimers());

  it("lists the work until it ends, and gives its result", async () => {
    let finish: (value: string) => void = () => undefined;
    const work = runAsListedJob("face-detection", () => new Promise<string>((resolve) => (finish = resolve)));
    expect(listRunningWork()).toMatchObject([{ kind: "job", label: "Detect faces", state: "running" }]);
    finish("faces");
    expect(await work).toBe("faces");
    expect(listRunningWork()).toEqual([]);
  });

  it("makes stopping wait until the work has ended, and saves nothing after the signal", async () => {
    vi.useFakeTimers();
    const save = vi.fn();
    const work = runAsListedJob("face-detection", async (signal) => {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      signal.throwIfAborted();
      save();
    });
    const stopped = expect(work).rejects.toThrow("The work was stopped.");
    expect(await Promise.race([stopRunningJobs(5_000), vi.advanceTimersByTimeAsync(900).then(() => "waiting")])).toBe("waiting");
    const stopping = stopRunningJobs(5_000);
    await vi.advanceTimersByTimeAsync(300);
    expect(await stopping).toBe(true);
    await stopped;
    expect(save).not.toHaveBeenCalled();
  });

  it("passes other errors on and is not listed any more", async () => {
    await expect(runAsListedJob("face-detection", () => Promise.reject(new Error("no model")))).rejects.toThrow("no model");
    expect(listRunningWork()).toEqual([]);
  });
});
