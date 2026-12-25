import { useCallback, useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type {
  FolderAiCoverageReport,
  FolderAiSummaryCacheSaveRequest,
  FolderAiSummaryCacheSnapshot,
  FolderAiSummaryOverviewReport,
  FolderTreeQuickScanBreakdown,
} from "../../shared/ipc";
import {
  buildFolderAiSummaryCacheFingerprint,
  type FolderAiSummaryCachePolicy,
} from "../../shared/folder-ai-summary-cache";
import { readFolderAiSummaryMemorySnapshot } from "../lib/folder-ai-summary-snapshot-cache";
import { mergeFolderTreeScanIntoOverview } from "../lib/merge-folder-tree-scan-overview";
import { useDesktopStore } from "../stores/desktop-store";

type Setter<T> = Dispatch<SetStateAction<T>>;

/** The loaded numbers of one folder. Written by `useFolderAiSummaryLoader` only. */
export interface FolderAiSummaryReportState {
  cachePolicy: FolderAiSummaryCachePolicy;
  loadSequenceRef: RefObject<number>;
  rawSnapshotRef: RefObject<FolderAiSummaryCacheSaveRequest | null>;
  overviewLoading: boolean;
  folderScanLoading: boolean;
  coverageLoading: boolean;
  error: string | null;
  selectedWithSubfolders: FolderAiCoverageReport | null;
  selectedDirectOnly: FolderAiCoverageReport | null;
  overviewReport: FolderAiSummaryOverviewReport | null;
  quickScanBreakdown: FolderTreeQuickScanBreakdown | null;
  summaryComputedAtMs: number | null;
  setOverviewLoading: Setter<boolean>;
  setFolderScanLoading: Setter<boolean>;
  setCoverageLoading: Setter<boolean>;
  setError: Setter<string | null>;
  setSelectedWithSubfolders: Setter<FolderAiCoverageReport | null>;
  setSelectedDirectOnly: Setter<FolderAiCoverageReport | null>;
  setOverviewReport: Setter<FolderAiSummaryOverviewReport | null>;
  setQuickScanBreakdown: Setter<FolderTreeQuickScanBreakdown | null>;
  setSummaryComputedAtMs: Setter<number | null>;
  applySnapshot: (snapshot: FolderAiSummaryCacheSnapshot) => void;
}

function useSummaryCachePolicy(): FolderAiSummaryCachePolicy {
  const folderScanOutdatedAfterDays = useDesktopStore(
    (state) => state.folderScanningSettings.markFolderScanOutdatedAfterDays,
  );
  const folderAiSummaryCacheTtlHours = useDesktopStore(
    (state) => state.folderScanningSettings.folderAiSummaryCacheTtlHours,
  );
  const quickScanMovedFileMatchMode = useDesktopStore(
    (state) => state.folderScanningSettings.quickScanMovedFileMatchMode,
  );
  const includeVideosInFaceCoverage = useDesktopStore((state) => state.faceDetectionSettings.detectFacesInVideoFiles);
  const minRotationConfidenceThreshold = useDesktopStore(
    (state) => state.wrongImageRotationDetectionSettings.minConfidenceThreshold,
  );
  return useMemo(
    () => ({
      ttlHours: folderAiSummaryCacheTtlHours,
      fingerprint: buildFolderAiSummaryCacheFingerprint({
        markFolderScanOutdatedAfterDays: folderScanOutdatedAfterDays,
        minRotationConfidenceThreshold,
        includeVideosInFaceCoverage,
        quickScanMovedFileMatchMode,
      }),
    }),
    [
      folderAiSummaryCacheTtlHours,
      folderScanOutdatedAfterDays,
      minRotationConfidenceThreshold,
      includeVideosInFaceCoverage,
      quickScanMovedFileMatchMode,
    ],
  );
}

/** State of the dashboard numbers. A new folder starts from its snapshot in memory, or empty and loading. */
export function useFolderAiSummaryReportState(folderPath: string): FolderAiSummaryReportState {
  const cachePolicy = useSummaryCachePolicy();
  const [bootSnapshot] = useState(() => readFolderAiSummaryMemorySnapshot(folderPath, cachePolicy, Date.now()));
  const loadSequenceRef = useRef(0);
  const rawSnapshotRef = useRef<FolderAiSummaryCacheSaveRequest | null>(bootSnapshot);
  const [renderedFolderPath, setRenderedFolderPath] = useState(folderPath);
  const [overviewLoading, setOverviewLoading] = useState(bootSnapshot == null);
  const [folderScanLoading, setFolderScanLoading] = useState(bootSnapshot == null);
  const [coverageLoading, setCoverageLoading] = useState(bootSnapshot == null);
  const [error, setError] = useState<string | null>(null);
  const [selectedWithSubfolders, setSelectedWithSubfolders] = useState<FolderAiCoverageReport | null>(
    bootSnapshot?.coverageRecursive ?? null,
  );
  const [selectedDirectOnly, setSelectedDirectOnly] = useState<FolderAiCoverageReport | null>(
    bootSnapshot?.coverageDirect ?? null,
  );
  const [overviewReport, setOverviewReport] = useState<FolderAiSummaryOverviewReport | null>(
    bootSnapshot ? mergeFolderTreeScanIntoOverview(bootSnapshot.overview, bootSnapshot.treeScan) : null,
  );
  const [summaryComputedAtMs, setSummaryComputedAtMs] = useState<number | null>(bootSnapshot?.computedAtMs ?? null);
  const [quickScanBreakdown, setQuickScanBreakdown] = useState<FolderTreeQuickScanBreakdown | null>(
    bootSnapshot?.treeScan.quickScanBreakdown ?? null,
  );

  const applySnapshot = useCallback((snapshot: FolderAiSummaryCacheSnapshot): void => {
    rawSnapshotRef.current = {
      folderPath: snapshot.folderPath,
      overview: snapshot.overview,
      treeScan: snapshot.treeScan,
      coverageRecursive: snapshot.coverageRecursive,
      coverageDirect: snapshot.coverageDirect,
    };
    setOverviewReport(mergeFolderTreeScanIntoOverview(snapshot.overview, snapshot.treeScan));
    setQuickScanBreakdown(snapshot.treeScan.quickScanBreakdown ?? null);
    setSelectedWithSubfolders(snapshot.coverageRecursive);
    setSelectedDirectOnly(snapshot.coverageDirect);
    setOverviewLoading(false);
    setFolderScanLoading(false);
    setCoverageLoading(false);
    setError(null);
    setSummaryComputedAtMs(snapshot.computedAtMs);
  }, []);

  if (renderedFolderPath !== folderPath) {
    loadSequenceRef.current += 1;
    setRenderedFolderPath(folderPath);
    const memory = readFolderAiSummaryMemorySnapshot(folderPath, cachePolicy, Date.now());
    if (memory) {
      applySnapshot(memory);
    } else {
      rawSnapshotRef.current = null;
      setOverviewReport(null);
      setQuickScanBreakdown(null);
      setSelectedWithSubfolders(null);
      setSelectedDirectOnly(null);
      setOverviewLoading(true);
      setFolderScanLoading(true);
      setCoverageLoading(true);
      setError(null);
      setSummaryComputedAtMs(null);
    }
  }

  return {
    cachePolicy,
    loadSequenceRef,
    rawSnapshotRef,
    overviewLoading,
    folderScanLoading,
    coverageLoading,
    error,
    selectedWithSubfolders,
    selectedDirectOnly,
    overviewReport,
    quickScanBreakdown,
    summaryComputedAtMs,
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
  };
}
