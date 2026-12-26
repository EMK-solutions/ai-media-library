// @vitest-environment jsdom

import { StrictMode, type ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderDuplicateScanResultPayload } from "../../shared/ipc";
import type { JobState, PipelineLifecycleEvent } from "../../shared/pipeline-types";
import { enqueueFolderDuplicateScan } from "../actions/duplicate-files-actions";
import { markDuplicateScanJobCancelRequested } from "../lib/duplicate-files-cancelled-scan-jobs";
import { DesktopStoreProvider, useDesktopStoreApi, type DesktopStore } from "../stores/desktop-store";
import { useDesktopNavigation, type DesktopNavigation } from "./use-desktop-navigation";

vi.mock("../actions/duplicate-files-actions", () => ({ enqueueFolderDuplicateScan: vi.fn() }));

const FOLDER = "C:\\Photos";
const RESULT: FolderDuplicateScanResultPayload = {
  folderPath: FOLDER,
  recursive: true,
  rows: [],
  skippedMissingContentHashCount: 0,
  skippedLargeFileCount: 0,
  skippedMissingOnDiskCount: 0,
};

const enqueue = vi.mocked(enqueueFolderDuplicateScan);
const getScanResult = vi.fn();
const lifecycleListeners = new Set<(event: PipelineLifecycleEvent) => void>();

function setup(): {
  navigation: () => DesktopNavigation;
  store: DesktopStore;
  setProgressPanelCollapsed: ReturnType<typeof vi.fn<(collapsed: boolean) => void>>;
  renderCount: () => number;
} {
  const setProgressPanelCollapsed = vi.fn<(collapsed: boolean) => void>();
  let renders = 0;
  const { result } = renderHook(
    () => {
      renders += 1;
      return { navigation: useDesktopNavigation({ setProgressPanelCollapsed }), store: useDesktopStoreApi() };
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <StrictMode>
          <DesktopStoreProvider>{children}</DesktopStoreProvider>
        </StrictMode>
      ),
    },
  );
  return {
    navigation: () => result.current.navigation,
    store: result.current.store,
    setProgressPanelCollapsed,
    renderCount: () => renders,
  };
}

async function finishJob(state: JobState, jobId = "job-1"): Promise<void> {
  await act(async () => {
    for (const listener of lifecycleListeners) {
      listener({
        type: "job-finished",
        bundleId: "bundle-1",
        jobId,
        pipelineId: "folder-duplicate-scan",
        state,
        error: null,
      });
    }
  });
}

async function startScan(navigation: () => DesktopNavigation): Promise<void> {
  await act(() =>
    navigation().mainPane.checkDuplicateFiles({ folderPath: FOLDER, recursive: true, fromInsights: true }),
  );
  act(() => navigation().setters.setDuplicateFilesPage(2));
}

beforeEach(() => {
  enqueue.mockReset().mockResolvedValue({ ok: true, bundleId: "bundle-1", jobId: "job-1" });
  getScanResult.mockReset().mockResolvedValue({ ok: true, result: RESULT });
  lifecycleListeners.clear();
  Object.defineProperty(window, "desktopApi", {
    configurable: true,
    value: {
      _logToMain: vi.fn(),
      getFolderDuplicateScanResult: getScanResult,
      pipelines: {
        onLifecycle: (listener: (event: PipelineLifecycleEvent) => void) => {
          lifecycleListeners.add(listener);
          return () => lifecycleListeners.delete(listener);
        },
      },
    },
  });
});

afterEach(() => {
  cleanup();
});

describe("duplicate scan", () => {
  it("R24: an accepted scan opens the view and unfolds the progress dock", async () => {
    const { navigation, setProgressPanelCollapsed } = setup();
    let scan: Promise<void> = Promise.resolve();
    act(() => {
      scan = navigation().mainPane.checkDuplicateFiles({ folderPath: FOLDER, recursive: true, fromInsights: false });
    });
    expect(navigation().state.duplicateFilesSession).toBeNull();
    expect(setProgressPanelCollapsed).not.toHaveBeenCalled();
    await act(() => scan);
    expect(navigation().state.duplicateFilesSession).toMatchObject({ kind: "scanning", jobId: "job-1" });
    expect(setProgressPanelCollapsed.mock.calls).toEqual([[false]]);
  });

  it("R28: a succeeded job fills the view and resets the page", async () => {
    const { navigation } = setup();
    await startScan(navigation);
    await finishJob("succeeded");
    await waitFor(() => expect(navigation().state.duplicateFilesSession).toEqual({ kind: "ready", payload: RESULT }));
    expect(navigation().state.duplicateFilesPage).toBe(0);
  });

  it("R28: a cancelled job closes the view and keeps the page and the mark", async () => {
    const { navigation } = setup();
    await startScan(navigation);
    await finishJob("cancelled");
    expect(navigation().state).toMatchObject({
      duplicateFilesSession: null,
      duplicateFilesPage: 2,
      duplicateScanLaunchedFromInsights: true,
    });
  });

  it("R28: a job that succeeds after its cancel request closes the view", async () => {
    const { navigation } = setup();
    await startScan(navigation);
    markDuplicateScanJobCancelRequested("job-1");
    await finishJob("succeeded");
    expect(navigation().state.duplicateFilesSession).toBeNull();
  });

  it("R28: another job leaves the waiting view open", async () => {
    const { navigation } = setup();
    await startScan(navigation);
    await finishJob("cancelled", "job-2");
    expect(navigation().state.duplicateFilesSession).toMatchObject({ kind: "scanning", jobId: "job-1" });
  });
});

describe("identity", () => {
  it("keeps update, actions and setters after state changes", async () => {
    const { navigation, store } = setup();
    const first = navigation();
    act(() => first.actions.openInvoicesReceipts());
    act(() => first.setters.setMainPaneViewMode("folderAiSummary"));
    act(() => store.getState().selectAlbum("album-1"));
    await startScan(navigation);
    const last = navigation();
    expect(last.state).not.toBe(first.state);
    expect(last.update).toBe(first.update);
    expect(last.actions).toBe(first.actions);
    expect(last.mainPane).toBe(first.mainPane);
    for (const key of Object.keys(first.setters) as Array<keyof typeof first.setters>) {
      expect(last.setters[key], key).toBe(first.setters[key]);
    }
  });

  it("does not render again for the same value", () => {
    const { navigation, renderCount } = setup();
    const [state, renders] = [navigation().state, renderCount()];
    act(() => {
      navigation().setters.setAlbumSearchControlsOpen(false);
      navigation().setters.setMainPaneViewMode((mode) => mode);
    });
    expect(renderCount()).toBe(renders);
    expect(navigation().state).toBe(state);
    act(() => navigation().setters.setAlbumSearchControlsOpen(true));
    expect(renderCount()).toBeGreaterThan(renders);
  });

  it("each setter changes its own field", () => {
    const { navigation } = setup();
    const scope = { folderPath: FOLDER, includeSubfolders: true };
    const before = navigation().state;
    act(() => {
      const { setters } = navigation();
      setters.setMainPaneViewMode("imageEditSuggestions");
      setters.setRotationReviewScope(scope);
      setters.setAlbumWorkspaceMode("create");
      setters.setAlbumSearchControlsOpen(true);
      setters.setYearAreaSubView("year-city");
      setters.setSimilarImagesPage((page) => page + 1);
      setters.setDuplicateFilesPage(2);
    });
    expect(navigation().state).toEqual({
      ...before,
      mainPaneViewMode: "imageEditSuggestions",
      rotationReviewScope: scope,
      albumWorkspaceMode: "create",
      albumSearchControlsOpen: true,
      yearAreaSubView: "year-city",
      similarImagesPage: 1,
      duplicateFilesPage: 2,
    });
  });
});
