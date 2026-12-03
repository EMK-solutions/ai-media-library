// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DesktopApi } from "../../shared/ipc";
import { createDesktopStore } from "../stores/desktop-store";
import {
  __resetDatabaseStartupGateForTesting,
  publishDatabaseStartupProgress,
} from "../startup/database-startup-gate";
import { refreshFolderAnalysisStatuses } from "./ipc-binding-helpers";

describe("refreshFolderAnalysisStatuses", () => {
  beforeEach(() => {
    __resetDatabaseStartupGateForTesting();
  });

  it("waits for the database before reading folder status", async () => {
    const getFolderAnalysisStatuses = vi.fn(async () => ({}));
    const getFolderAiRollupsBatch = vi.fn(async () => ({}));
    window.desktopApi = {
      getFolderAnalysisStatuses,
      getFolderAiRollupsBatch,
    } as unknown as DesktopApi;
    const store = createDesktopStore({ libraryRoots: ["C:/library"] });

    const pending = refreshFolderAnalysisStatuses(store);
    expect(getFolderAnalysisStatuses).not.toHaveBeenCalled();
    expect(getFolderAiRollupsBatch).not.toHaveBeenCalled();

    publishDatabaseStartupProgress({ stage: "ready", label: "Database ready" });
    await pending;
    expect(getFolderAnalysisStatuses).toHaveBeenCalledTimes(1);
    expect(getFolderAiRollupsBatch).toHaveBeenCalledWith(["C:/library"]);
  });
});
