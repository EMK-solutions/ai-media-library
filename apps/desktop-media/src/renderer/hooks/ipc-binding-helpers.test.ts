// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DesktopApi } from "../../shared/ipc";
import { createDesktopStore } from "../stores/desktop-store";
import {
  __resetDatabaseStartupGateForTesting,
  publishDatabaseStartupProgress,
} from "../startup/database-startup-gate";
import { DEFAULT_FOLDER_SCANNING_SETTINGS } from "../../shared/ipc";
import type { FolderStatusJobId, FolderStatusProgress } from "../../shared/folder-status";
import { setFolderStatusJob } from "../actions/folder-dashboard-actions";
import {
  clearPendingRefreshTimers,
  queueFolderStatusRefresh,
  refreshFolderAnalysisStatuses,
  refreshFolderStatusProgress,
} from "./ipc-binding-helpers";

describe("refreshFolderAnalysisStatuses", () => {
  beforeEach(() => {
    __resetDatabaseStartupGateForTesting();
  });

  it("waits for the database before reading folder status", async () => {
    const getFolderAnalysisStatuses = vi.fn(async () => ({}));
    const getFolderStatusProgress = vi.fn(async () => ({}));
    window.desktopApi = {
      getFolderAnalysisStatuses,
      getFolderStatusProgress,
    } as unknown as DesktopApi;
    const store = createDesktopStore({ libraryRoots: ["C:/library"] });

    const pending = refreshFolderAnalysisStatuses(store);
    expect(getFolderAnalysisStatuses).not.toHaveBeenCalled();
    expect(getFolderStatusProgress).not.toHaveBeenCalled();

    publishDatabaseStartupProgress({ stage: "ready", label: "Database ready" });
    await pending;
    expect(getFolderAnalysisStatuses).toHaveBeenCalledTimes(1);
    expect(getFolderStatusProgress).toHaveBeenCalledWith(["C:/library"], ["semantic", "face", "photo"]);
  });
});

describe("refreshFolderStatusProgress", () => {
  const LIBRARY = "C:/library";
  const COUNTS: FolderStatusProgress = { photo: { done: 1, failed: 0, total: 2 } };
  const getFolderStatusProgress = vi.fn<DesktopApi["getFolderStatusProgress"]>();

  function storeWithJobs(folderStatusJobs: FolderStatusJobId[]): ReturnType<typeof createDesktopStore> {
    return createDesktopStore({
      libraryRoots: [LIBRARY],
      folderScanningSettings: { ...DEFAULT_FOLDER_SCANNING_SETTINGS, folderStatusJobs },
    });
  }

  beforeEach(() => {
    __resetDatabaseStartupGateForTesting();
    publishDatabaseStartupProgress({ stage: "ready", label: "Database ready" });
    getFolderStatusProgress.mockReset().mockResolvedValue({ [LIBRARY]: COUNTS });
    window.desktopApi = { getFolderStatusProgress } as unknown as DesktopApi;
  });

  afterEach(() => {
    clearPendingRefreshTimers();
    vi.useRealTimers();
  });

  it("asks for the selected jobs and stores the counts", async () => {
    const store = storeWithJobs(["photo", "speech"]);
    await refreshFolderStatusProgress(store);
    expect(getFolderStatusProgress).toHaveBeenCalledWith([LIBRARY], ["photo", "speech"]);
    expect(store.getState().folderStatusProgressByPath).toEqual({ [LIBRARY]: COUNTS });
  });

  it("does not ask without selected jobs", async () => {
    await refreshFolderStatusProgress(storeWithJobs([]));
    expect(getFolderStatusProgress).not.toHaveBeenCalled();
  });

  it("says that the status is not available only until the next try, and not for an older choice", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const store = storeWithJobs(["photo"]);
    getFolderStatusProgress.mockRejectedValueOnce(new Error("broken"));
    await refreshFolderStatusProgress(store);
    expect(store.getState().folderStatusUnavailable).toBe(true);

    let fail: (error: Error) => void = () => undefined;
    getFolderStatusProgress.mockReturnValueOnce(new Promise((_resolve, reject) => (fail = reject)));
    const pending = refreshFolderStatusProgress(store);
    await vi.waitFor(() => expect(getFolderStatusProgress).toHaveBeenCalledTimes(2));
    expect(store.getState().folderStatusUnavailable).toBe(false);
    store.setState((s) => {
      s.folderScanningSettings.folderStatusJobs = ["speech"];
    });
    fail(new Error("broken"));
    await pending;
    expect(store.getState().folderStatusUnavailable).toBe(false);
    vi.restoreAllMocks();
  });

  it("drops an answer for an older choice of jobs", async () => {
    const store = storeWithJobs(["photo"]);
    let answer: (value: Record<string, FolderStatusProgress>) => void = () => undefined;
    getFolderStatusProgress.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const pending = refreshFolderStatusProgress(store);
    await vi.waitFor(() => expect(getFolderStatusProgress).toHaveBeenCalled());
    setFolderStatusJob(store, "geo", true);
    answer({ [LIBRARY]: COUNTS });
    await pending;
    expect(store.getState().folderStatusProgressByPath).toEqual({});
  });

  it("logs a failed query and says that the status is not available until a query works", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const store = storeWithJobs(["photo"]);
    getFolderStatusProgress.mockRejectedValueOnce(new Error("malformed JSON"));
    await refreshFolderStatusProgress(store);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(store.getState().folderStatusUnavailable).toBe(true);

    await refreshFolderStatusProgress(store);
    expect(store.getState().folderStatusUnavailable).toBe(false);
    expect(store.getState().folderStatusProgressByPath).toEqual({ [LIBRARY]: COUNTS });
    warn.mockRestore();
  });

  it("joins queued refreshes", async () => {
    vi.useFakeTimers();
    const store = storeWithJobs(["rotation"]);
    queueFolderStatusRefresh(store);
    queueFolderStatusRefresh(store);
    await vi.advanceTimersByTimeAsync(300);
    expect(getFolderStatusProgress).toHaveBeenCalledTimes(1);

    queueFolderStatusRefresh(store);
    clearPendingRefreshTimers();
    await vi.advanceTimersByTimeAsync(300);
    expect(getFolderStatusProgress).toHaveBeenCalledTimes(1);
  });
});
