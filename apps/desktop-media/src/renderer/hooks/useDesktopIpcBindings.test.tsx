// @vitest-environment jsdom

import type { ReactElement, ReactNode } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderStatusJobId } from "../../shared/folder-status";
import { DEFAULT_APP_SETTINGS, DEFAULT_FOLDER_SCANNING_SETTINGS, type AppSettings, type DesktopApi } from "../../shared/ipc";
import {
  DEFAULT_NAVIGATION_PANEL_SETTINGS,
  type NavigationPanelSettings,
} from "../../shared/navigation-panel-settings";
import {
  __resetDatabaseStartupGateForTesting,
  publishDatabaseStartupProgress,
} from "../startup/database-startup-gate";
import type { AiPipelineCompletionSignal } from "../stores/desktop-slice";
import { DesktopStoreProvider, useDesktopStoreApi, type DesktopStore } from "../stores/desktop-store";
import {
  useDesktopInitialization,
  useDesktopIpcBindings,
  useDesktopSettingsPersistence,
  useDesktopSettingsSyncFromMain,
} from "./useDesktopIpcBindings";

const LIBRARY = "C:/library";
const getFolderStatusProgress = vi.fn(async () => ({}));
const invalidateFolderAiSummaryCache = vi.fn(async () => undefined);

/** Every `on…` channel takes a listener and never calls it. */
function mockDesktopApi(more: Record<string, unknown> = {}): DesktopApi {
  const known: Record<string, unknown> = { getFolderStatusProgress, invalidateFolderAiSummaryCache, ...more };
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

const OWN_PANEL: NavigationPanelSettings = {
  layout: "icon",
  visible: false,
  edgeReveal: true,
  floatOverPage: true,
  hideOnItemSelect: true,
};

/** The save hook together with the hook that takes the broadcast of the main process. */
async function renderSettingsHooks(settingsRead = true): Promise<DesktopStore> {
  const { result } = renderHook(
    () => {
      useDesktopSettingsPersistence();
      useDesktopSettingsSyncFromMain();
      return useDesktopStoreApi();
    },
    {
      wrapper: ({ children }: { children: ReactNode }): ReactElement => (
        <DesktopStoreProvider initialState={{ persistedSettingsHydrated: settingsRead }}>{children}</DesktopStoreProvider>
      ),
    },
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200);
  });
  return result.current;
}

describe("saving the layout of the left panel", () => {
  const saveSettings = vi.fn(async (_settings: AppSettings): Promise<void> => undefined);
  let broadcast: (settings: AppSettings) => void = () => undefined;

  /** The main process sends every save back as a new object. */
  async function broadcastLastSave(): Promise<void> {
    const saved = saveSettings.mock.lastCall?.[0];
    if (!saved) throw new Error("nothing was saved");
    await act(async () => broadcast(structuredClone(saved)));
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    __resetDatabaseStartupGateForTesting();
    window.desktopApi = mockDesktopApi({
      saveSettings,
      onSettingsSaved: (listener: (settings: AppSettings) => void) => {
        broadcast = listener;
        return () => undefined;
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("saves one change once, with all values, also after its broadcast", async () => {
    const store = await renderSettingsHooks();
    act(() => store.getState().setNavigationPanel(OWN_PANEL));
    expect(saveSettings).toHaveBeenCalledTimes(1);
    expect(saveSettings.mock.lastCall?.[0].navigationPanel).toEqual(OWN_PANEL);

    await broadcastLastSave();
    expect(saveSettings).toHaveBeenCalledTimes(1);
    expect(store.getState().navigationPanel).toEqual(OWN_PANEL);
  });

  it("saves nothing before the stored settings are read, and nothing when they arrive", async () => {
    const store = await renderSettingsHooks(false);
    act(() => store.getState().setNavigationPanel(OWN_PANEL));
    act(() => store.setState((state) => void (state.settingsReadFailed = true)));
    act(() => store.getState().setNavigationPanel({ ...OWN_PANEL, visible: true }));
    expect(saveSettings).not.toHaveBeenCalled();

    await act(async () => broadcast({ ...DEFAULT_APP_SETTINGS, clientId: "client", navigationPanel: OWN_PANEL }));
    expect(store.getState().navigationPanel).toEqual(OWN_PANEL);
    expect(saveSettings).not.toHaveBeenCalled();
    act(() => store.getState().setNavigationPanel(DEFAULT_NAVIGATION_PANEL_SETTINGS));
    expect(saveSettings).toHaveBeenCalledTimes(1);
  });

  it("saves nothing for equal values", async () => {
    const store = await renderSettingsHooks();
    act(() => store.getState().setNavigationPanel({ ...DEFAULT_NAVIGATION_PANEL_SETTINGS }));
    act(() => {
      store.setState((state) => {
        state.navigationPanel = { ...DEFAULT_NAVIGATION_PANEL_SETTINGS };
      });
    });
    expect(saveSettings).not.toHaveBeenCalled();
  });
});

describe("settingsReadFailed", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    __resetDatabaseStartupGateForTesting();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("is set when the settings cannot be read", async () => {
    const pending = (): Promise<never> => new Promise<never>(() => undefined);
    window.desktopApi = mockDesktopApi({
      getSettings: vi.fn(async () => Promise.reject(new Error("no settings"))),
      getAiInferenceGpuOptions: pending,
      pipelines: { getSnapshot: pending },
    });
    const { result } = renderHook(
      () => {
        useDesktopInitialization();
        return useDesktopStoreApi();
      },
      {
        wrapper: ({ children }: { children: ReactNode }): ReactElement => (
          <DesktopStoreProvider>{children}</DesktopStoreProvider>
        ),
      },
    );
    expect(result.current.getState().settingsReadFailed).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.getState().settingsReadFailed).toBe(true);
    expect(result.current.getState().persistedSettingsHydrated).toBe(false);
  });
});
