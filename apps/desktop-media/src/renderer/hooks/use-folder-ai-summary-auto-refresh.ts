import { useCallback, useEffect, useRef } from "react";
import type { FolderAiSummaryCacheSaveRequest, FolderSummaryCardId } from "../../shared/ipc";
import { normalizeFolderAiSummaryCachePath } from "../../shared/folder-ai-summary-cache";
import {
  faceFilesCompleteRefreshJobId,
  shouldRefreshFolderAiSummaryAfterPipeline,
  shouldRefreshFolderAiSummaryAfterScan,
} from "../lib/folder-ai-summary-scan-refresh";
import {
  invalidateFolderAiSummarySnapshots,
  persistFolderAiSummarySnapshot,
} from "../lib/folder-ai-summary-snapshot-cache";
import { mergeFolderCoverageSections } from "../lib/folder-summary-coverage-merge";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import type { LoadFolderAiSummary } from "./use-folder-ai-summary-loader";
import type { FolderAiSummaryReportState } from "./use-folder-ai-summary-report-state";

/** Loads the dashboard when it opens, and again when a scan or an AI job for this folder finishes. */
export function useFolderAiSummaryAutoRefresh(
  folderPath: string,
  report: FolderAiSummaryReportState,
  load: LoadFolderAiSummary,
): void {
  const lastMetadataScanCompletion = useDesktopStore((state) => state.lastMetadataScanCompletion);
  const lastAiPipelineCompletion = useDesktopStore((state) => state.lastAiPipelineCompletion);
  const pipelineRunning = useDesktopStore((state) => state.pipelineRunning);
  const faceFilesCompleteJobId = faceFilesCompleteRefreshJobId(folderPath, pipelineRunning);
  const refreshedFaceFilesJobIdRef = useRef<string | null>(null);
  const {
    loadSequenceRef,
    rawSnapshotRef,
    setError,
    setSelectedWithSubfolders,
    setSelectedDirectOnly,
    setSummaryComputedAtMs,
  } = report;

  const refreshPipelineCards = useCallback(async (sections: FolderSummaryCardId[]) => {
    if (!folderPath || sections.length === 0) return;
    const loadSequence = loadSequenceRef.current;
    try {
      const [withSubfolders, directOnly] = await Promise.all([
        window.desktopApi.getFolderAiCoverage(folderPath, true, sections),
        window.desktopApi.getFolderAiCoverage(folderPath, false, sections),
      ]);
      if (loadSequenceRef.current !== loadSequence) return;
      const base = rawSnapshotRef.current;
      const mergedRecursive = base
        ? mergeFolderCoverageSections(base.coverageRecursive, withSubfolders, sections)
        : null;
      const mergedDirect = base
        ? mergeFolderCoverageSections(base.coverageDirect, directOnly, sections)
        : null;
      setSelectedWithSubfolders((current) =>
        mergedRecursive ?? (current ? mergeFolderCoverageSections(current, withSubfolders, sections) : current),
      );
      setSelectedDirectOnly((current) =>
        mergedDirect ?? (current ? mergeFolderCoverageSections(current, directOnly, sections) : current),
      );
      if (
        base &&
        mergedRecursive &&
        mergedDirect &&
        normalizeFolderAiSummaryCachePath(base.folderPath) === normalizeFolderAiSummaryCachePath(folderPath)
      ) {
        const request: FolderAiSummaryCacheSaveRequest = {
          ...base,
          coverageRecursive: mergedRecursive,
          coverageDirect: mergedDirect,
        };
        rawSnapshotRef.current = request;
        const saved = await persistFolderAiSummarySnapshot(request);
        if (loadSequenceRef.current === loadSequence && saved) setSummaryComputedAtMs(saved.computedAtMs);
      }
    } catch {
      if (loadSequenceRef.current !== loadSequence) return;
      setError(UI_TEXT.folderAiSummaryError);
    }
  }, [
    folderPath,
    loadSequenceRef,
    rawSnapshotRef,
    setError,
    setSelectedWithSubfolders,
    setSelectedDirectOnly,
    setSummaryComputedAtMs,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const completion = lastMetadataScanCompletion;
    if (!completion || !shouldRefreshFolderAiSummaryAfterScan(folderPath, completion)) return;
    const paths = [completion.folderPath, ...completion.foldersTouched];
    void (async () => {
      await invalidateFolderAiSummarySnapshots(paths);
      await load("refresh");
    })();
  }, [folderPath, lastMetadataScanCompletion, load]);

  useEffect(() => {
    const completion = lastAiPipelineCompletion;
    if (!completion || !shouldRefreshFolderAiSummaryAfterPipeline(folderPath, completion)) return;
    void (async () => {
      await invalidateFolderAiSummarySnapshots([completion.folderPath]);
      if (completion.cards && completion.cards.length > 0) {
        await refreshPipelineCards(completion.cards);
        return;
      }
      await load("refresh");
    })();
  }, [folderPath, lastAiPipelineCompletion, load, refreshPipelineCards]);

  useEffect(() => {
    if (!faceFilesCompleteJobId || refreshedFaceFilesJobIdRef.current === faceFilesCompleteJobId) return;
    refreshedFaceFilesJobIdRef.current = faceFilesCompleteJobId;
    void (async () => {
      await invalidateFolderAiSummarySnapshots([folderPath]);
      await refreshPipelineCards(["face"]);
    })();
  }, [faceFilesCompleteJobId, folderPath, refreshPipelineCards]);
}
