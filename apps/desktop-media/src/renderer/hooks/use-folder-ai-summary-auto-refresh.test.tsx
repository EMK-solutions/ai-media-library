// @vitest-environment jsdom

import type { ReactElement, ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { DesktopApi } from "../../shared/ipc";
import { DesktopStoreProvider, useDesktopStoreApi } from "../stores/desktop-store";
import { useFolderAiSummaryAutoRefresh } from "./use-folder-ai-summary-auto-refresh";
import { useFolderAiSummaryReportState } from "./use-folder-ai-summary-report-state";

const FOLDER = "C:/library/trip";

it("refreshes the card of each job when two jobs finish in the same tick", async () => {
  const getFolderAiCoverage = vi.fn(async () => ({}));
  const invalidateFolderAiSummaryCache = vi.fn(async () => undefined);
  window.desktopApi = { getFolderAiCoverage, invalidateFolderAiSummaryCache } as unknown as DesktopApi;
  const load = vi.fn(async () => undefined);
  const { result } = renderHook(
    () => {
      useFolderAiSummaryAutoRefresh(FOLDER, useFolderAiSummaryReportState(FOLDER), load);
      return useDesktopStoreApi();
    },
    {
      wrapper: ({ children }: { children: ReactNode }): ReactElement => (
        <DesktopStoreProvider>{children}</DesktopStoreProvider>
      ),
    },
  );

  const completion = { folderPath: FOLDER, completedAt: "2026-05-01T12:00:00.000Z" };
  act(() => {
    const { setLastAiPipelineCompletion } = result.current.getState();
    setLastAiPipelineCompletion({ ...completion, jobId: "gps-geocode", kind: "geo", cards: ["geo"] });
    setLastAiPipelineCompletion({ ...completion, jobId: "speech", kind: "speech", cards: ["speech"] });
  });

  await waitFor(() => expect(getFolderAiCoverage).toHaveBeenCalledTimes(4));
  expect(getFolderAiCoverage).toHaveBeenCalledWith(FOLDER, true, ["geo"]);
  expect(getFolderAiCoverage).toHaveBeenCalledWith(FOLDER, true, ["speech"]);
});
