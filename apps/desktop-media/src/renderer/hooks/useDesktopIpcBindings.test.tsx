// @vitest-environment jsdom

import type { ReactElement, ReactNode } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderStatusJobId } from "../../shared/folder-status";
import { DEFAULT_FOLDER_SCANNING_SETTINGS, type DesktopApi } from "../../shared/ipc";
import {
  __resetDatabaseStartupGateForTesting,
  publishDatabaseStartupProgress,
} from "../startup/database-startup-gate";
import type { AiPipelineCompletionSignal } from "../stores/desktop-slice";
import { DesktopStoreProvider, useDesktopStoreApi, type DesktopStore } from "../stores/desktop-store";
import { useDesktopIpcBindings } from "./useDesktopIpcBindings";

const LIBRARY = "C:/library";
const getFolderStatusProgress = vi.fn(async () => ({}));
const invalidateFolderAiSummaryCache = vi.fn(async () => undefined);

/** Every `on…` channel takes a listener and never calls it. */
function mockDesktopApi(): DesktopApi {
  const known: Record<string, unknown> = { getFolderStatusProgress, invalidateFolderAiSummaryCache };
  return new Proxy({} as DesktopApi, {
    get: (_target, name) => known[String(name)] ?? (() => () => undefined),
  });
}

function renderBindings(folderStatusJobs: FolderStatusJobId[]): DesktopStore {
  const initialState = {
    libraryRoots: [LIBRARY],
    folderScanningSettings: { ...DEFAULT_FOLDER_SCANNING_SETTINGS, folderStatusJobs },
  };
  const { result } = renderHook(
    () => {
      useDesktopIpcBindings();
      return useDesktopStoreApi();
    },
    {
      wrapper: ({ children }: { children: ReactNode }): ReactElement => (
        <DesktopStoreProvider initialState={initialState}>{children}</DesktopStoreProvider>
      ),
    },
  );
  return result.current;
}

async function finishJob(store: DesktopStore, kind: AiPipelineCompletionSignal["kind"]): Promise<void> {
  await act(async () => {
    store.getState().setLastAiPipelineCompletion({
      jobId: `${kind}-job`,
      folderPath: LIBRARY,
      kind,
      completedAt: "2026-05-01T12:00:00.000Z",
    });
    await vi.advanceTimersByTimeAsync(300);
  });
}

describe("useDesktopIpcBindings after a finished job", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    __resetDatabaseStartupGateForTesting();
    publishDatabaseStartupProgress({ stage: "ready", label: "Database ready" });
    window.desktopApi = mockDesktopApi();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it.each(["rotation", "speech", "geo"] as const)("reads the folder status after a selected %s job", async (kind) => {
    const store = renderBindings(["photo", kind]);
    await finishJob(store, kind);
    expect(getFolderStatusProgress).toHaveBeenCalledTimes(1);
    expect(getFolderStatusProgress).toHaveBeenCalledWith([LIBRARY], ["photo", kind]);
  });

  it("does not read it after a job that does not count", async () => {
    const store = renderBindings(["photo"]);
    await finishJob(store, "speech");
    expect(getFolderStatusProgress).not.toHaveBeenCalled();
    expect(invalidateFolderAiSummaryCache).toHaveBeenCalledWith([LIBRARY]);
  });

  it("leaves image analysis to its own progress listener", async () => {
    const store = renderBindings(["photo"]);
    await finishJob(store, "photo");
    expect(getFolderStatusProgress).not.toHaveBeenCalled();
    expect(invalidateFolderAiSummaryCache).toHaveBeenCalledWith([LIBRARY]);
  });
});
