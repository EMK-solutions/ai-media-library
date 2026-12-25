import { useCallback } from "react";
import type {
  FolderAiCoverageReport,
  FolderAiSummaryCacheSaveRequest,
  FolderAiSummaryOverviewReport,
  FolderTreeScanSummary,
} from "../../shared/ipc";
import { debugFolderAiSummary } from "../lib/folder-ai-summary-debug";
import {
  persistFolderAiSummarySnapshot,
  readFolderAiSummaryMemorySnapshot,
  readPersistedFolderAiSummarySnapshot,
} from "../lib/folder-ai-summary-snapshot-cache";
import { mergeFolderTreeScanIntoOverview } from "../lib/merge-folder-tree-scan-overview";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import type { FolderAiSummaryReportState } from "./use-folder-ai-summary-report-state";

export type LoadFolderAiSummary = (mode?: "initial" | "refresh") => Promise<void>;

/** Loads the numbers of the dashboard from a snapshot, or from three queries that fill the cards one by one. */
export function useFolderAiSummaryLoader(folderPath: string, report: FolderAiSummaryReportState): LoadFolderAiSummary {
  const folderScanOutdatedAfterDays = useDesktopStore(
    (state) => state.folderScanningSettings.markFolderScanOutdatedAfterDays,
  );
  const {
    cachePolicy,
    loadSequenceRef,
    rawSnapshotRef,
    setOverviewLoading,
    setFolderScanLoading,
    setCoverageLoading,
    setError,
    setSelectedWithSubfolders,
    setSelectedDirectOnly,
    setOverviewReport,
    setQuickScanBreakdown,
    setSummaryComputedAtMs,
    applySnapshot,
  } = report;

  return useCallback(async (mode: "initial" | "refresh" = "initial") => {
    if (!folderPath) return;
    const loadSequence = (loadSequenceRef.current += 1);
    const bypassCache = mode === "refresh";
    const loadStartedAt = performance.now();
    debugFolderAiSummary("renderer:load-start", { folderPath, loadSequence, mode });
    if (!bypassCache && cachePolicy.ttlHours > 0) {
      const memory = readFolderAiSummaryMemorySnapshot(folderPath, cachePolicy, Date.now());
      if (memory && loadSequenceRef.current === loadSequence) {
        applySnapshot(memory);
        return;
      }
    }
    const replaceVisibleCards = mode === "initial";
    setOverviewLoading(true);
    setFolderScanLoading(true);
    setCoverageLoading(true);
    setError(null);
    if (replaceVisibleCards) {
      setOverviewReport(null);
      setSelectedWithSubfolders(null);
      setSelectedDirectOnly(null);
      setQuickScanBreakdown(null);
      setSummaryComputedAtMs(null);
    }
    try {
      if (!bypassCache && cachePolicy.ttlHours > 0) {
        const persisted = await readPersistedFolderAiSummarySnapshot(folderPath, cachePolicy, Date.now());
        if (loadSequenceRef.current !== loadSequence) return;
        if (persisted) {
          applySnapshot(persisted);
          return;
        }
      }
      const loaded: {
        overview: FolderAiSummaryOverviewReport | null;
        scan: FolderTreeScanSummary | null;
        coverage: { recursive: FolderAiCoverageReport; direct: FolderAiCoverageReport } | null;
      } = { overview: null, scan: null, coverage: null };
      const failSection = (setLoading: (loading: boolean) => void): void => {
        if (loadSequenceRef.current !== loadSequence) return;
        setError(UI_TEXT.folderAiSummaryError);
        setLoading(false);
      };
      const overviewStartedAt = performance.now();
      const overviewPromise = window.desktopApi.getFolderAiSummaryOverview(folderPath, {
        includeSubfolders: false,
        bypassCache,
      });
      const folderScanStartedAt = performance.now();
      const folderScanPromise = window.desktopApi.getFolderTreeScanSummary(
        folderPath,
        folderScanOutdatedAfterDays,
        bypassCache,
      );
      const coverageStartedAt = performance.now();
      const coveragePromise = Promise.all([
        window.desktopApi.getFolderAiCoverage(folderPath, true, undefined, bypassCache),
        window.desktopApi.getFolderAiCoverage(folderPath, false, undefined, bypassCache),
      ]);

      const overviewUpdate = overviewPromise
        .then((overview) => {
          if (loadSequenceRef.current !== loadSequence) return;
          loaded.overview = overview;
          setOverviewReport(loaded.scan ? mergeFolderTreeScanIntoOverview(overview, loaded.scan) : overview);
          setOverviewLoading(false);
          debugFolderAiSummary("renderer:overview-received", {
            folderPath,
            loadSequence,
            elapsedMs: Math.round(performance.now() - overviewStartedAt),
            totalImages: overview.selectedWithSubfolders.totalImages,
            totalVideos: overview.selectedWithSubfolders.totalVideos,
          });
        })
        .catch(() => failSection(setOverviewLoading));

      const folderScanUpdate = folderScanPromise
        .then((scanSummary) => {
          if (loadSequenceRef.current !== loadSequence) return;
          loaded.scan = scanSummary;
          setQuickScanBreakdown(scanSummary.quickScanBreakdown ?? null);
          setOverviewReport((current) => (current ? mergeFolderTreeScanIntoOverview(current, scanSummary) : current));
          setFolderScanLoading(false);
          debugFolderAiSummary("renderer:tree-scan-received", {
            folderPath,
            loadSequence,
            elapsedMs: Math.round(performance.now() - folderScanStartedAt),
            hasDirectSubfolders: scanSummary.hasDirectSubfolders,
          });
        })
        .catch(() => failSection(setFolderScanLoading));

      const coverageUpdate = coveragePromise
        .then(([withSubfolders, directOnly]) => {
          if (loadSequenceRef.current !== loadSequence) return;
          loaded.coverage = { recursive: withSubfolders, direct: directOnly };
          setSelectedWithSubfolders(withSubfolders);
          setSelectedDirectOnly(directOnly);
          setCoverageLoading(false);
          debugFolderAiSummary("renderer:coverage-received", {
            folderPath,
            loadSequence,
            elapsedMs: Math.round(performance.now() - coverageStartedAt),
            totalImages: withSubfolders.totalImages,
          });
        })
        .catch(() => failSection(setCoverageLoading));

      await Promise.allSettled([overviewUpdate, folderScanUpdate, coverageUpdate]);
      if (loadSequenceRef.current === loadSequence && loaded.overview && loaded.scan && loaded.coverage) {
        const request: FolderAiSummaryCacheSaveRequest = {
          folderPath,
          overview: loaded.overview,
          treeScan: loaded.scan,
          coverageRecursive: loaded.coverage.recursive,
          coverageDirect: loaded.coverage.direct,
        };
        rawSnapshotRef.current = request;
        const saved = await persistFolderAiSummarySnapshot(request);
        if (loadSequenceRef.current === loadSequence && saved) {
          setSummaryComputedAtMs(saved.computedAtMs);
        }
      }
    } catch {
      if (loadSequenceRef.current !== loadSequence) return;
      setError(UI_TEXT.folderAiSummaryError);
      setSelectedWithSubfolders(null);
      setSelectedDirectOnly(null);
    } finally {
      if (loadSequenceRef.current === loadSequence) {
        setOverviewLoading(false);
        setFolderScanLoading(false);
        setCoverageLoading(false);
        debugFolderAiSummary("renderer:load-complete", {
          folderPath,
          loadSequence,
          elapsedMs: Math.round(performance.now() - loadStartedAt),
        });
      }
    }
  }, [
    folderPath,
    folderScanOutdatedAfterDays,
    cachePolicy,
    loadSequenceRef,
    rawSnapshotRef,
    setOverviewLoading,
    setFolderScanLoading,
    setCoverageLoading,
    setError,
    setSelectedWithSubfolders,
    setSelectedDirectOnly,
    setOverviewReport,
    setQuickScanBreakdown,
    setSummaryComputedAtMs,
    applySnapshot,
  ]);
}
