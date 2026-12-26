// @vitest-environment jsdom

import { createElement, type ReactElement, type ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { DesktopApi } from "../../shared/ipc";
import type { BundleView, JobView, PipelineQueueSnapshot } from "../../shared/pipeline-types";
import {
  createDesktopStore,
  DesktopStoreProvider,
  useDesktopStoreApi,
  type DesktopStore,
} from "../stores/desktop-store";
import { syncSummaryPipelineCompletionsFromQueueSnapshot, usePipelineQueueBinding } from "./use-pipeline-queue-binding";

function job(overrides: Partial<JobView> & Pick<JobView, "jobId" | "pipelineId" | "state" | "params">): JobView {
  return {
    progress: {
      phase: null,
      processed: 0,
      total: null,
      message: null,
      details: null,
      lastUpdatedAt: Date.parse("2026-05-01T12:00:00.000Z"),
    },
    error: null,
    startedAt: Date.parse("2026-05-01T12:00:00.000Z"),
    finishedAt: Date.parse("2026-05-01T12:01:00.000Z"),
    ...overrides,
  };
}

function snapshotWithRecentJob(recentJob: JobView): PipelineQueueSnapshot {
  const bundle: BundleView = {
    bundleId: "bundle-1",
    displayName: "Test bundle",
    state: recentJob.state === "succeeded" ? "succeeded" : "failed",
    jobs: [recentJob],
    enqueuedAt: Date.parse("2026-05-01T11:59:00.000Z"),
    startedAt: Date.parse("2026-05-01T12:00:00.000Z"),
    finishedAt: Date.parse("2026-05-01T12:01:00.000Z"),
  };
  return { running: [], queued: [], recent: [bundle] };
}

function speechBundle(bundleId: string, finishedAt: string): BundleView {
  const recentJob = job({
    jobId: "video-speech-to-text",
    pipelineId: "video-speech-to-text",
    state: "succeeded",
    params: { folderPath: `C:\\videos\\${bundleId}`, recursive: true },
    finishedAt: Date.parse(finishedAt),
  });
  return { ...snapshotWithRecentJob(recentJob).recent[0]!, bundleId };
}

function recordSignals(store: DesktopStore): string[] {
  const folders: string[] = [];
  store.subscribe((state, previous) => {
    const signal = state.lastAiPipelineCompletion;
    if (signal && signal !== previous.lastAiPipelineCompletion) folders.push(signal.folderPath);
  });
  return folders;
}

const FIRST = speechBundle("first", "2026-05-01T12:01:00.000Z");
const SECOND = speechBundle("second", "2026-05-01T12:02:00.000Z");
const THIRD = speechBundle("third", "2026-05-01T12:03:00.000Z");

describe("completion signals of bundles with the same job id", () => {
  it("gives one signal for each bundle", () => {
    const store = createDesktopStore();
    const signals = recordSignals(store);
    const seenJobKeys = new Set<string>();
    syncSummaryPipelineCompletionsFromQueueSnapshot(store, { running: [], queued: [], recent: [FIRST] }, seenJobKeys);
    const next = { running: [], queued: [], recent: [SECOND, FIRST] };
    syncSummaryPipelineCompletionsFromQueueSnapshot(store, next, seenJobKeys);
    syncSummaryPipelineCompletionsFromQueueSnapshot(store, next, seenJobKeys);
    expect(signals).toEqual(["C:\\videos\\first", "C:\\videos\\second"]);
  });

  it("gives the signals of one snapshot with the oldest first", () => {
    const store = createDesktopStore();
    const signals = recordSignals(store);
    const snapshot = { running: [], queued: [], recent: [THIRD, SECOND, FIRST] };
    syncSummaryPipelineCompletionsFromQueueSnapshot(store, snapshot, new Set());
    expect(signals).toEqual(["C:\\videos\\first", "C:\\videos\\second", "C:\\videos\\third"]);
  });

  it("does not repeat old bundles in the hook, also when its effect runs twice", async () => {
    let push: (snapshot: PipelineQueueSnapshot) => void = () => undefined;
    const pipelines = {
      getSnapshot: vi.fn(async () => ({ running: [], queued: [], recent: [FIRST] })),
      onQueueChanged: (listener: typeof push) => {
        push = listener;
        return () => undefined;
      },
      onJobProgress: () => () => undefined,
      onLifecycle: () => () => undefined,
    };
    window.desktopApi = { pipelines } as unknown as DesktopApi;
    let signals: string[] = [];
    let recordedStore: DesktopStore | null = null;
    function Recorder({ children }: { children: ReactNode }): ReactNode {
      const store = useDesktopStoreApi();
      if (store !== recordedStore) {
        recordedStore = store;
        signals = recordSignals(store);
      }
      return children;
    }
    const wrapper = ({ children }: { children: ReactNode }): ReactElement =>
      createElement(DesktopStoreProvider, null, createElement(Recorder, null, children));
    await act(async () => {
      renderHook(() => usePipelineQueueBinding(), { wrapper, reactStrictMode: true });
    });
    expect(pipelines.getSnapshot).toHaveBeenCalledTimes(2);
    act(() => push({ running: [], queued: [], recent: [SECOND, FIRST] }));
    act(() => push({ running: [], queued: [], recent: [SECOND, FIRST] }));
    expect(signals).toEqual(["C:\\videos\\first", "C:\\videos\\second"]);
  });
});

describe("syncSummaryPipelineCompletionsFromQueueSnapshot", () => {
  it("publishes a completion signal for a queued rotation pipeline without running real AI", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();

    syncSummaryPipelineCompletionsFromQueueSnapshot(
      store,
      snapshotWithRecentJob(
        job({
          jobId: "rotation-job",
          pipelineId: "image-rotation-precheck",
          state: "succeeded",
          params: { folderPath: "C:\\photos\\trip", recursive: true },
        }),
      ),
      seenJobIds,
    );

    expect(store.getState().lastAiPipelineCompletion).toEqual({
      jobId: "rotation-job",
      folderPath: "C:\\photos\\trip",
      kind: "rotation",
      completedAt: "2026-05-01T12:01:00.000Z",
      cards: ["rotation"],
    });
  });

  it("publishes a completion signal for gps-geocode so geo-location summaries refresh", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();

    syncSummaryPipelineCompletionsFromQueueSnapshot(
      store,
      snapshotWithRecentJob(
        job({
          jobId: "gps-job",
          pipelineId: "gps-geocode",
          state: "succeeded",
          params: { folderPath: "C:\\photos\\trip", recursive: true },
        }),
      ),
      seenJobIds,
    );

    expect(store.getState().lastAiPipelineCompletion).toEqual({
      jobId: "gps-job",
      folderPath: "C:\\photos\\trip",
      kind: "geo",
      completedAt: "2026-05-01T12:01:00.000Z",
      cards: ["geo"],
    });
  });

  it("publishes a completion signal for path LLM analysis so folder summaries refresh", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();

    syncSummaryPipelineCompletionsFromQueueSnapshot(
      store,
      snapshotWithRecentJob(
        job({
          jobId: "path-llm-job",
          pipelineId: "path-llm-analysis",
          state: "succeeded",
          params: { folderPath: "C:\\photos\\trip", recursive: true },
        }),
      ),
      seenJobIds,
    );

    expect(store.getState().lastAiPipelineCompletion).toEqual({
      jobId: "path-llm-job",
      folderPath: "C:\\photos\\trip",
      kind: "path-llm",
      completedAt: "2026-05-01T12:01:00.000Z",
      cards: ["geo"],
    });
  });

  it("does not publish duplicate completion signals for repeated queue snapshots", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();
    const snapshot = snapshotWithRecentJob(
      job({
        jobId: "face-job",
        pipelineId: "face-detection",
        state: "succeeded",
        params: { folderPath: "C:\\photos", recursive: true },
      }),
    );

    syncSummaryPipelineCompletionsFromQueueSnapshot(store, snapshot, seenJobIds);
    const firstSignal = store.getState().lastAiPipelineCompletion;
    store.getState().setLastAiPipelineCompletion({
      jobId: "sentinel",
      folderPath: "C:\\other",
      kind: "photo",
      completedAt: "2026-05-01T13:00:00.000Z",
    });
    syncSummaryPipelineCompletionsFromQueueSnapshot(store, snapshot, seenJobIds);

    expect(firstSignal?.jobId).toBe("face-job");
    expect(store.getState().lastAiPipelineCompletion?.jobId).toBe("sentinel");
  });

  it("publishes completion signal for cancelled summary job when some files were processed", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();

    syncSummaryPipelineCompletionsFromQueueSnapshot(
      store,
      snapshotWithRecentJob(
        job({
          jobId: "semantic-cancelled-job",
          pipelineId: "semantic-index",
          state: "cancelled",
          params: { folderPath: "C:\\photos\\trip", recursive: true },
          progress: {
            phase: "indexing",
            processed: 12,
            total: 20,
            message: "Cancelled by user",
            details: null,
            lastUpdatedAt: Date.parse("2026-05-01T12:00:00.000Z"),
          },
        }),
      ),
      seenJobIds,
    );

    expect(store.getState().lastAiPipelineCompletion).toEqual({
      jobId: "semantic-cancelled-job",
      folderPath: "C:\\photos\\trip",
      kind: "semantic",
      completedAt: "2026-05-01T12:01:00.000Z",
      cards: ["semantic"],
    });
  });

  it("ignores cancelled summary job when nothing was processed", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();

    syncSummaryPipelineCompletionsFromQueueSnapshot(
      store,
      snapshotWithRecentJob(
        job({
          jobId: "face-cancelled-empty",
          pipelineId: "face-detection",
          state: "cancelled",
          params: { folderPath: "C:\\photos\\trip", recursive: true },
          progress: {
            phase: "queued",
            processed: 0,
            total: 20,
            message: "Cancelled before start",
            details: null,
            lastUpdatedAt: Date.parse("2026-05-01T12:00:00.000Z"),
          },
        }),
      ),
      seenJobIds,
    );

    expect(store.getState().lastAiPipelineCompletion).toBeNull();
  });

  it("publishes a completion signal when video speech to text finishes", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();

    syncSummaryPipelineCompletionsFromQueueSnapshot(
      store,
      snapshotWithRecentJob(
        job({
          jobId: "speech-job",
          pipelineId: "video-speech-to-text",
          state: "succeeded",
          params: { folderPath: "C:\\videos\\trip", recursive: true },
        }),
      ),
      seenJobIds,
    );

    expect(store.getState().lastAiPipelineCompletion).toEqual({
      jobId: "speech-job",
      folderPath: "C:\\videos\\trip",
      kind: "speech",
      completedAt: "2026-05-01T12:01:00.000Z",
      cards: ["speech"],
    });
  });

  it("publishes a speech signal when cancel happens after a video was transcribed", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();

    syncSummaryPipelineCompletionsFromQueueSnapshot(
      store,
      snapshotWithRecentJob(
        job({
          jobId: "speech-cancelled-job",
          pipelineId: "video-speech-to-text",
          state: "cancelled",
          params: { folderPath: "C:\\videos\\trip", recursive: true },
          progress: {
            phase: "transcribing",
            processed: 2,
            total: 5,
            message: "Cancelled by user",
            details: null,
            lastUpdatedAt: Date.parse("2026-05-01T12:00:00.000Z"),
          },
        }),
      ),
      seenJobIds,
    );

    expect(store.getState().lastAiPipelineCompletion?.kind).toBe("speech");
    expect(store.getState().lastAiPipelineCompletion?.jobId).toBe("speech-cancelled-job");
  });

  it("ignores a cancelled speech job that saved no videos", () => {
    const store = createDesktopStore();
    const seenJobIds = new Set<string>();

    syncSummaryPipelineCompletionsFromQueueSnapshot(
      store,
      snapshotWithRecentJob(
        job({
          jobId: "speech-cancelled-empty",
          pipelineId: "video-speech-to-text",
          state: "cancelled",
          params: { folderPath: "C:\\videos\\trip", recursive: true },
          progress: {
            phase: "transcribing",
            processed: 0,
            total: 5,
            message: "Cancelled before the first video finished",
            details: null,
            lastUpdatedAt: Date.parse("2026-05-01T12:00:00.000Z"),
          },
        }),
      ),
      seenJobIds,
    );

    expect(store.getState().lastAiPipelineCompletion).toBeNull();
  });
});
