import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { RefreshCw, X } from "lucide-react";
import type {
  DesktopMediaItemMetadata,
  FolderAiCoverageReport,
  FolderAiFailedFileItem,
  FolderAiPipelineKind,
  FolderAiSummaryCacheSaveRequest,
  FolderAiSummaryCacheSnapshot,
  FolderAiSummaryOverviewReport,
  FolderSummaryCardId,
  FolderTreeQuickScanBreakdown,
  FolderTreeScanSummary,
  ScanFolderMetadataScope,
} from "../../shared/ipc";
import {
  buildFolderAiSummaryCacheFingerprint,
  normalizeFolderAiSummaryCachePath,
} from "../../shared/folder-ai-summary-cache";
import { useFolderAiSummaryGeoPlay } from "../hooks/use-folder-ai-summary-geo-play";
import { useFolderAiSummaryPipelineActions } from "../hooks/use-folder-ai-summary-pipeline-actions";
import { cn } from "../lib/cn";
import {
  faceFilesCompleteRefreshJobId,
  shouldRefreshFolderAiSummaryAfterPipeline,
  shouldRefreshFolderAiSummaryAfterScan,
} from "../lib/folder-ai-summary-scan-refresh";
import { mergeFolderCoverageSections } from "../lib/folder-summary-coverage-merge";
import { mergeFolderTreeScanIntoOverview } from "../lib/merge-folder-tree-scan-overview";
import {
  formatFolderAiSummaryUpdatedAgo,
  invalidateFolderAiSummarySnapshots,
  persistFolderAiSummarySnapshot,
  readFolderAiSummaryMemorySnapshot,
  readPersistedFolderAiSummarySnapshot,
} from "../lib/folder-ai-summary-snapshot-cache";
import type { FaceDetectionRunScope } from "../lib/face-detection-run-scope";
import { UI_TEXT } from "../lib/ui-text";
import type { FailedListContext, SummaryPipelineKind } from "../types/folder-ai-summary-types";
import { DesktopFolderAiFailedList } from "./DesktopFolderAiFailedList";
import { DesktopFolderAiSummaryDashboard } from "./DesktopFolderAiSummaryDashboard";
import { DesktopFolderQuickScanSummaryTable } from "./DesktopFolderQuickScanSummaryTable";
import { DesktopFolderAiSummaryTable } from "./DesktopFolderAiSummaryTable";
import { DesktopFolderGeoSummaryTable } from "./DesktopFolderGeoSummaryTable";
import { DesktopFolderFaceSummaryTable } from "./DesktopFolderFaceSummaryTable";
import { DesktopFolderSpeechSummaryTable } from "./DesktopFolderSpeechSummaryTable";
import { PendingSpinner } from "./folder-ai-summary/SummaryStatusPrimitives";
import { useDesktopStore } from "../stores/desktop-store";
import { useFolderAiSummaryTableStream } from "../hooks/use-folder-ai-summary-table-stream";
import { useFolderFaceSummaryStream } from "../hooks/use-folder-face-summary-stream";
import { useFolderSpeechSummaryStream } from "../hooks/use-folder-speech-summary-stream";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import { PipelineOnboardingModal, type PipelineOnboardingSlideId } from "./folder-ai-summary/PipelineOnboardingModal";
import { SpeechModelDownloadDialog } from "./folder-ai-summary/SpeechModelDownloadDialog";

type SummaryTab = "summary" | "face" | "speech" | "ai" | "geo";

/** Set to `true` to log `[debug][folder-ai-summary]` lines in the renderer console. */
const DEBUG_FOLDER_AI_SUMMARY = false;

function debugFolderAiSummary(message: string, details?: Record<string, unknown>): void {
  if (!DEBUG_FOLDER_AI_SUMMARY) return;
  console.log("[debug][folder-ai-summary]", message, details ?? {});
}

interface DesktopFolderAiSummaryViewProps {
  folderPath: string;
  onBackToPhotos: () => void;
  onRunSemanticPipeline?: (folderPath: string, recursive: boolean, overrideExisting: boolean) => Promise<void> | void;
  onRunFacePipeline?: (
    folderPath: string,
    recursive: boolean,
    overrideExisting: boolean,
    scope?: FaceDetectionRunScope,
  ) => Promise<void> | void;
  onRunPhotoPipeline?: (folderPath: string, recursive: boolean, overrideExisting: boolean) => Promise<void> | void;
  /** Same as sidebar row menu "AI analysis dashboard" for the given path. */
  onOpenFolderSummary?: (folderPath: string) => void;
  onOpenRotationReview?: (folderPath: string, includeSubfolders: boolean) => void;
}

function SummaryTabs({
  activeTab,
  onTabChange,
}: {
  activeTab: SummaryTab;
  onTabChange: (tab: SummaryTab) => void;
}): ReactElement {
  const tabs: Array<{ id: SummaryTab; label: string }> = [
    { id: "summary", label: UI_TEXT.folderAiSummaryTabSummary },
    { id: "ai", label: UI_TEXT.folderAiSummaryTabAiPipelines },
    { id: "face", label: UI_TEXT.folderAiSummaryTabFaceDetection },
    { id: "speech", label: UI_TEXT.folderAiSummaryTabSpeechToText },
    { id: "geo", label: UI_TEXT.folderAiSummaryTabGeoLocation },
  ];
  return (
    <div className="inline-flex w-fit flex-wrap gap-2 border-b border-border" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          className={cn(
            "m-0 rounded-none border-0 border-b-2 bg-transparent px-3 py-2 text-xl font-semibold shadow-none",
            activeTab === tab.id
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
          onClick={() => onTabChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function DetailsLoadingSpinner(): ReactElement {
  return (
    <div className="flex min-h-[220px] items-center justify-center" aria-label={UI_TEXT.folderAiSummaryLoading}>
      <PendingSpinner className="h-14 w-14" />
    </div>
  );
}

export function DesktopFolderAiSummaryView({
  folderPath,
  onBackToPhotos,
  onRunSemanticPipeline,
  onRunFacePipeline,
  onRunPhotoPipeline,
  onOpenFolderSummary,
  onOpenRotationReview,
}: DesktopFolderAiSummaryViewProps): ReactElement {
  const lastMetadataScanCompletion = useDesktopStore((state) => state.lastMetadataScanCompletion);
  const lastAiPipelineCompletion = useDesktopStore((state) => state.lastAiPipelineCompletion);
  const pipelineRunning = useDesktopStore((state) => state.pipelineRunning);
  const faceFilesCompleteJobId = faceFilesCompleteRefreshJobId(folderPath, pipelineRunning);
  const refreshedFaceFilesJobIdRef = useRef<string | null>(null);
  const selectedFolderChildrenCount = useDesktopStore((state) => state.childrenByPath[folderPath]?.length ?? 0);
  const folderScanOutdatedAfterDays = useDesktopStore(
    (state) => state.folderScanningSettings.markFolderScanOutdatedAfterDays,
  );
  const folderAiSummaryCacheTtlHours = useDesktopStore(
    (state) => state.folderScanningSettings.folderAiSummaryCacheTtlHours,
  );
  const quickScanMovedFileMatchMode = useDesktopStore(
    (state) => state.folderScanningSettings.quickScanMovedFileMatchMode,
  );
  const includeVideosInFaceCoverage = useDesktopStore(
    (state) => state.faceDetectionSettings.detectFacesInVideoFiles,
  );
  const minRotationConfidenceThreshold = useDesktopStore(
    (state) => state.wrongImageRotationDetectionSettings.minConfidenceThreshold,
  );
  const detectLocationFromGps = useDesktopStore((state) => state.folderScanningSettings.detectLocationFromGps);
  const cachePolicy = useMemo(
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
  const [summaryNowMs, setSummaryNowMs] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<SummaryTab>("summary");
  const [failedListContext, setFailedListContext] = useState<FailedListContext | null>(null);
  const [failedListLoading, setFailedListLoading] = useState(false);
  const [failedListError, setFailedListError] = useState<string | null>(null);
  const [failedListItems, setFailedListItems] = useState<FolderAiFailedFileItem[]>([]);
  const [failedListMetaByPath, setFailedListMetaByPath] = useState<Record<string, DesktopMediaItemMetadata>>({});
  const [folderScanPending, setFolderScanPending] = useState(false);
  const [quickScanBreakdown, setQuickScanBreakdown] = useState<FolderTreeQuickScanBreakdown | null>(
    bootSnapshot?.treeScan.quickScanBreakdown ?? null,
  );
  const [aiSubfoldersDetailTab, setAiSubfoldersDetailTab] = useState<"pipelines" | "quick">("pipelines");
  const [onboardingSlideId, setOnboardingSlideId] = useState<PipelineOnboardingSlideId>("face");
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const {
    actionPendingPipeline,
    runPipelineForFolderWithSubfolders,
    runFaceDetection,
    speechDownloadPrompt,
    confirmSpeechDownload,
    cancelSpeechDownload,
  } = useFolderAiSummaryPipelineActions({
    folderPath,
    onRunSemanticPipeline,
    onRunFacePipeline,
    onRunPhotoPipeline,
  });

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

  useEffect(() => {
    const timer = window.setInterval(() => setSummaryNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const load = useCallback(async (mode: "initial" | "refresh" = "initial") => {
    if (!folderPath) return;
    const loadSequence = loadSequenceRef.current + 1;
    loadSequenceRef.current = loadSequence;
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
        .catch(() => {
          if (loadSequenceRef.current !== loadSequence) return;
          setError(UI_TEXT.folderAiSummaryError);
          setOverviewLoading(false);
        });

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
        .catch(() => {
          if (loadSequenceRef.current !== loadSequence) return;
          setError(UI_TEXT.folderAiSummaryError);
          setFolderScanLoading(false);
        });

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
        .catch(() => {
          if (loadSequenceRef.current !== loadSequence) return;
          setError(UI_TEXT.folderAiSummaryError);
          setCoverageLoading(false);
        });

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
  }, [applySnapshot, cachePolicy, folderPath, folderScanOutdatedAfterDays]);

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
  }, [folderPath]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setAiSubfoldersDetailTab("pipelines");
  }, [folderPath]);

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

  useEffect(() => {
    if (failedListItems.length === 0) {
      setFailedListMetaByPath({});
      return;
    }
    let cancelled = false;
    const loadMeta = async (): Promise<void> => {
      try {
        const byPath = await window.desktopApi.getMediaItemsByPaths(failedListItems.map((item) => item.path));
        if (!cancelled) setFailedListMetaByPath(byPath);
      } catch {
        if (!cancelled) setFailedListMetaByPath({});
      }
    };
    void loadMeta();
    return () => {
      cancelled = true;
    };
  }, [failedListItems]);

  const loadFailedList = useCallback(async (context: FailedListContext): Promise<void> => {
    setFailedListLoading(true);
    setFailedListError(null);
    try {
      const items = await window.desktopApi.getFolderAiFailedFiles(
        context.folderPath,
        context.pipeline,
        context.recursive,
      );
      setFailedListItems(items);
    } catch {
      setFailedListItems([]);
      setFailedListError(UI_TEXT.folderAiSummaryFailedListError);
    } finally {
      setFailedListLoading(false);
    }
  }, []);

  const openFailedList = useCallback(
    (targetFolderPath: string, pipeline: FolderAiPipelineKind, recursive: boolean, folderLabel: string): void => {
      const context: FailedListContext = { folderPath: targetFolderPath, pipeline, recursive, folderLabel };
      setFailedListContext(context);
      void loadFailedList(context);
    },
    [loadFailedList],
  );

  const runFolderScanWithSubfolders = useCallback(
    async (scope: ScanFolderMetadataScope): Promise<void> => {
      if (!folderPath || folderScanPending) return;
      setFolderScanPending(true);
      try {
        await window.desktopApi.scanFolderMetadata({ folderPath, recursive: true, scanScope: scope });
        await load("refresh");
      } finally {
        setFolderScanPending(false);
      }
    },
    [folderPath, folderScanPending, load],
  );

  const runDashboardPipeline = useCallback(
    async (pipeline: SummaryPipelineKind): Promise<void> => {
      await runPipelineForFolderWithSubfolders(pipeline);
    },
    [runPipelineForFolderWithSubfolders],
  );

  const openOnboarding = useCallback((pipeline: SummaryPipelineKind | "geo" | "folderScan"): void => {
    if (pipeline === "face" || pipeline === "rotation") {
      setOnboardingSlideId(pipeline);
      setOnboardingOpen(true);
      return;
    }
    if (pipeline === "geo" || pipeline === "folderScan" || pipeline === "speech") {
      setOnboardingSlideId(pipeline);
      setOnboardingOpen(true);
    }
  }, []);

  const iconBtnClass =
    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-input bg-secondary p-0 shadow-none";
  const isFailedListView = failedListContext !== null;
  const loading = overviewLoading || folderScanLoading || coverageLoading;
  const hasSubfolders =
    selectedFolderChildrenCount > 0 ||
    (overviewReport ? overviewReport.hasDirectSubfolders || overviewReport.subfolders.length > 0 : false);
  const summaryTitle = hasSubfolders ? UI_TEXT.folderAiSummaryTreeTitle : UI_TEXT.folderAiSummaryFolderTitle;
  const dashboardCoverage = hasSubfolders ? selectedWithSubfolders : selectedDirectOnly;
  const dashboardOverview = hasSubfolders ? overviewReport?.selectedWithSubfolders : overviewReport?.selectedDirectOnly;
  const {
    geoPlayPending,
    runGeoLocation,
    geoDownloadDialogOpen,
    geoDownloadBusy,
    confirmGeoDownload,
    cancelGeoDownloadDialog,
  } = useFolderAiSummaryGeoPlay({
    folderPath,
    hasSubfolders,
    dashboardOverview,
    folderScanLoading,
    overviewLoading,
    folderScanOutdatedAfterDays,
    detectLocationFromGps,
    load: () => load("refresh"),
  });
  const failedListPipelineLabel =
    failedListContext?.pipeline === "photo"
      ? UI_TEXT.folderAiSummaryColumnPhoto
      : failedListContext?.pipeline === "face"
        ? UI_TEXT.folderAiSummaryColumnFace
        : failedListContext?.pipeline === "speech"
          ? UI_TEXT.folderAiSummaryTabSpeechToText
          : UI_TEXT.folderAiSummaryColumnSemantic;

  const faceStreamEnabled =
    activeTab === "face" &&
    !loading &&
    !error &&
    !isFailedListView &&
    Boolean(selectedWithSubfolders && selectedDirectOnly && dashboardCoverage);

  const faceStream = useFolderFaceSummaryStream(folderPath, faceStreamEnabled);

  const speechStreamEnabled =
    activeTab === "speech" &&
    !loading &&
    !error &&
    !isFailedListView &&
    Boolean(selectedWithSubfolders && selectedDirectOnly && dashboardCoverage);

  const speechStream = useFolderSpeechSummaryStream(folderPath, speechStreamEnabled);

  const aiGeoStreamEnabled =
    (activeTab === "ai" || activeTab === "geo") &&
    !loading &&
    !error &&
    !isFailedListView &&
    Boolean(selectedWithSubfolders && selectedDirectOnly && dashboardCoverage);

  const aiGeoStream = useFolderAiSummaryTableStream(folderPath, aiGeoStreamEnabled);

  const summaryPageStickyStackRef = useRef<HTMLDivElement>(null);
  const [stickyStackHeightPx, setStickyStackHeightPx] = useState(88);

  const showSummaryTabs =
    !loading &&
    !error &&
    !isFailedListView &&
    Boolean(selectedWithSubfolders && selectedDirectOnly && dashboardCoverage);

  useLayoutEffect(() => {
    const el = summaryPageStickyStackRef.current;
    if (!el) return;
    const measure = (): void => {
      setStickyStackHeightPx(Math.ceil(el.getBoundingClientRect().height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return (): void => {
      ro.disconnect();
    };
  }, [showSummaryTabs, activeTab, summaryTitle, isFailedListView, folderPath, loading, error]);

  const stickyStackCssVar: CSSProperties = {
    ["--folder-ai-sticky-stack-offset" as string]: `${stickyStackHeightPx}px`,
  };

  return (
    <div className="relative flex w-full max-w-screen-2xl flex-col gap-0 px-5 py-4" style={stickyStackCssVar}>
      <div
        ref={summaryPageStickyStackRef}
        className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 pt-1">
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-lg">
              {isFailedListView ? UI_TEXT.folderAiSummaryFailedListTitle : summaryTitle}
            </h2>
            <p className="m-0 mt-1 break-all text-sm text-muted-foreground">{folderPath}</p>
            {summaryComputedAtMs != null && !loading && !error ? (
              <p className="m-0 mt-1 text-xs text-muted-foreground" title={UI_TEXT.folderAiSummaryCacheAgeHint}>
                {formatFolderAiSummaryUpdatedAgo(summaryComputedAtMs, summaryNowMs)}
              </p>
            ) : null}
          </div>
          <div className="inline-flex shrink-0 items-center gap-2">
            <button
              type="button"
              className={cn(iconBtnClass, "disabled:cursor-wait")}
              disabled={loading || (failedListContext != null && failedListLoading)}
              onClick={() => {
                if (failedListContext) void loadFailedList(failedListContext);
                else {
                  void load("refresh");
                  if (activeTab === "face") faceStream.refresh();
                  if (activeTab === "speech") speechStream.refresh();
                  if (activeTab === "ai" || activeTab === "geo") aiGeoStream.refresh();
                }
              }}
              aria-label={UI_TEXT.folderAiSummaryRefresh}
              title={UI_TEXT.folderAiSummaryRefresh}
            >
              {loading || (failedListContext != null && failedListLoading) ? (
                <PendingSpinner className="h-[18px] w-[18px]" />
              ) : (
                <RefreshCw size={18} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className={iconBtnClass}
              onClick={onBackToPhotos}
              aria-label={UI_TEXT.folderAiSummaryBack}
              title={UI_TEXT.folderAiSummaryBack}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        {showSummaryTabs ? (
          <>
            <SummaryTabs activeTab={activeTab} onTabChange={setActiveTab} />
            {/*
              Opaque strip between tabs and scrolling table: included in sticky stack height so
              thead `top` clears this gap and scrolling rows never show through it.
            */}
            <div className="h-3 shrink-0 bg-background" aria-hidden />
          </>
        ) : null}
      </div>

      {isFailedListView ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            className="m-0 inline-flex h-8 items-center justify-center rounded-md border border-input bg-secondary px-3 text-sm shadow-none"
            onClick={() => setFailedListContext(null)}
          >
            {UI_TEXT.folderAiSummaryFailedListBack}
          </button>
          <p className="m-0 text-sm text-muted-foreground">
            {`${failedListPipelineLabel} - ${failedListContext.folderLabel}`}
          </p>
        </div>
      ) : null}

      {error ? <p className="m-0 mt-4 text-red-400">{error}</p> : null}

      {!error && !isFailedListView && (loading || !selectedWithSubfolders || !selectedDirectOnly || !dashboardCoverage) ? (
        <div className="mt-4">
          <DesktopFolderAiSummaryDashboard
            coverage={dashboardCoverage ?? undefined}
            overview={dashboardOverview}
            overviewLoading={overviewLoading || !dashboardOverview}
            folderScanLoading={folderScanLoading || !dashboardOverview}
            coverageLoading={coverageLoading || !dashboardCoverage}
            hasSubfolders={hasSubfolders}
          />
        </div>
      ) : null}

      {!loading && !error && !isFailedListView && selectedWithSubfolders && selectedDirectOnly && dashboardCoverage ? (
        <>
          {activeTab === "summary" ? (
            <div className="mt-4">
              <DesktopFolderAiSummaryDashboard
                coverage={dashboardCoverage}
                overview={dashboardOverview}
                overviewLoading={overviewLoading || !dashboardOverview}
                folderScanLoading={folderScanLoading || !dashboardOverview}
                coverageLoading={coverageLoading}
                actionPendingPipeline={actionPendingPipeline}
                onRunPipeline={(pipeline) => void runDashboardPipeline(pipeline)}
                onRunFaceDetection={(scope) => void runFaceDetection(scope)}
                actionPendingGeoLocation={geoPlayPending}
                onRunGeoLocation={
                  dashboardCoverage.geo.locationDetails.totalWithGps > 0
                    ? () => void runGeoLocation()
                    : undefined
                }
                lockFolderScanInteraction={geoPlayPending}
                lockGeoLocationInteraction={folderScanPending}
                onOpenPipelineInfo={openOnboarding}
                onViewRotationResults={
                  (dashboardCoverage.rotation.issueCount ?? 0) > 0 && onOpenRotationReview
                    ? () => onOpenRotationReview(folderPath, true)
                    : undefined
                }
                actionPendingFolderScan={folderScanPending}
                onRunFolderScan={(scope) => void runFolderScanWithSubfolders(scope)}
                hasSubfolders={hasSubfolders}
              />
            </div>
          ) : null}
          {activeTab === "face" ? (
            faceStream.streamError && faceStream.rowSpecs.length === 0 ? (
              <p className="m-0 text-sm text-red-400">{faceStream.streamError}</p>
            ) : faceStream.rowSpecs.length === 0 ? (
              <DetailsLoadingSpinner />
            ) : (
              <DesktopFolderFaceSummaryTable
                rootFolderPath={folderPath}
                rowSpecs={faceStream.rowSpecs}
                summariesByRowId={faceStream.summariesByRowId}
                coverageByRowId={faceStream.coverageByRowId}
                allDone={faceStream.allDone}
                streamError={faceStream.streamError}
                subfoldersLoading={faceStream.subfoldersLoading}
                onRequestSubfolders={faceStream.requestSubfolders}
                onOpenFolderSummary={onOpenFolderSummary}
                onOpenFailedList={openFailedList}
                onRunPipeline={(pipeline) => void runPipelineForFolderWithSubfolders(pipeline)}
                actionPendingPipeline={actionPendingPipeline}
              />
            )
          ) : null}
          {activeTab === "speech" ? (
            speechStream.streamError && speechStream.rowSpecs.length === 0 ? (
              <p className="m-0 text-sm text-red-400">{speechStream.streamError}</p>
            ) : speechStream.rowSpecs.length === 0 ? (
              <DetailsLoadingSpinner />
            ) : (
              <DesktopFolderSpeechSummaryTable
                rootFolderPath={folderPath}
                rowSpecs={speechStream.rowSpecs}
                speechByRowId={speechStream.speechByRowId}
                allDone={speechStream.allDone}
                streamError={speechStream.streamError}
                subfoldersLoading={speechStream.subfoldersLoading}
                onRequestSubfolders={speechStream.requestSubfolders}
                onOpenFolderSummary={onOpenFolderSummary}
                onOpenFailedList={openFailedList}
                onRunPipeline={(pipeline) => void runPipelineForFolderWithSubfolders(pipeline)}
                actionPendingPipeline={actionPendingPipeline}
              />
            )
          ) : null}
          {activeTab === "ai" ? (
            aiGeoStream.streamError && aiGeoStream.rowSpecs.length === 0 ? (
              <p className="m-0 text-sm text-red-400">{aiGeoStream.streamError}</p>
            ) : aiGeoStream.rowSpecs.length === 0 ? (
              <DetailsLoadingSpinner />
            ) : quickScanBreakdown ? (
              <>
                <div
                  className="inline-flex w-fit flex-wrap gap-2 border-b border-border"
                  role="tablist"
                  aria-label={UI_TEXT.folderAiSummaryTabAiPipelines}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={aiSubfoldersDetailTab === "pipelines"}
                    className={cn(
                      "m-0 rounded-none border-0 border-b-2 bg-transparent px-3 py-2 text-lg font-semibold shadow-none",
                      aiSubfoldersDetailTab === "pipelines"
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setAiSubfoldersDetailTab("pipelines")}
                  >
                    {UI_TEXT.folderAiSummarySubfoldersNestedTabAiPipelines}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={aiSubfoldersDetailTab === "quick"}
                    className={cn(
                      "m-0 rounded-none border-0 border-b-2 bg-transparent px-3 py-2 text-lg font-semibold shadow-none",
                      aiSubfoldersDetailTab === "quick"
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setAiSubfoldersDetailTab("quick")}
                  >
                    {UI_TEXT.folderAiSummarySubfoldersNestedTabQuickScan}
                  </button>
                </div>
                <div className="h-3 shrink-0 bg-background" aria-hidden />
                {aiSubfoldersDetailTab === "pipelines" ? (
                  <DesktopFolderAiSummaryTable
                    folderPath={folderPath}
                    selectedWithSubfolders={aiGeoStream.selectedWithSubfolders}
                    selectedDirectOnly={aiGeoStream.selectedDirectOnly}
                    subfolders={aiGeoStream.subfolders}
                    streamRowsIncomplete={!aiGeoStream.allDone}
                    streamError={aiGeoStream.streamError}
                    onRunPipeline={(pipeline) => void runPipelineForFolderWithSubfolders(pipeline)}
                    actionPendingPipeline={actionPendingPipeline}
                    onOpenFolderSummary={onOpenFolderSummary}
                    onOpenFailedList={openFailedList}
                    onOpenWronglyRotatedImages={
                      onOpenRotationReview
                        ? (reviewFolderPath) => onOpenRotationReview(reviewFolderPath, true)
                        : undefined
                    }
                  />
                ) : (
                  <DesktopFolderQuickScanSummaryTable
                    folderPath={folderPath}
                    breakdown={quickScanBreakdown}
                    hasSubfolders={hasSubfolders}
                  />
                )}
              </>
            ) : (
              <DesktopFolderAiSummaryTable
                folderPath={folderPath}
                selectedWithSubfolders={aiGeoStream.selectedWithSubfolders}
                selectedDirectOnly={aiGeoStream.selectedDirectOnly}
                subfolders={aiGeoStream.subfolders}
                streamRowsIncomplete={!aiGeoStream.allDone}
                streamError={aiGeoStream.streamError}
                onRunPipeline={(pipeline) => void runPipelineForFolderWithSubfolders(pipeline)}
                actionPendingPipeline={actionPendingPipeline}
                onOpenFolderSummary={onOpenFolderSummary}
                onOpenFailedList={openFailedList}
                onOpenWronglyRotatedImages={
                  onOpenRotationReview
                    ? (reviewFolderPath) => onOpenRotationReview(reviewFolderPath, true)
                    : undefined
                }
              />
            )
          ) : null}
          {activeTab === "geo" ? (
            aiGeoStream.streamError && aiGeoStream.rowSpecs.length === 0 ? (
              <p className="m-0 text-sm text-red-400">{aiGeoStream.streamError}</p>
            ) : aiGeoStream.rowSpecs.length === 0 ? (
              <DetailsLoadingSpinner />
            ) : (
              <DesktopFolderGeoSummaryTable
                folderPath={folderPath}
                selectedWithSubfolders={aiGeoStream.selectedWithSubfolders}
                selectedDirectOnly={aiGeoStream.selectedDirectOnly}
                subfolders={aiGeoStream.subfolders}
                streamRowsIncomplete={!aiGeoStream.allDone}
                streamError={aiGeoStream.streamError}
                onOpenFolderSummary={onOpenFolderSummary}
              />
            )
          ) : null}
        </>
      ) : null}

      {isFailedListView ? (
        <DesktopFolderAiFailedList
          loading={failedListLoading}
          error={failedListError}
          items={failedListItems}
          metaByPath={failedListMetaByPath}
        />
      ) : null}

      <ConfirmActionDialog
        open={geoDownloadDialogOpen}
        title={UI_TEXT.folderAiSummaryGeoDownloadDialogTitle}
        confirmLabel={UI_TEXT.folderAiSummaryGeoDownloadConfirm}
        cancelLabel="Cancel"
        isBusy={geoDownloadBusy}
        tone="default"
        emphasizeCancel
        onConfirm={() => void confirmGeoDownload()}
        onCancel={cancelGeoDownloadDialog}
      >
        {UI_TEXT.folderAiSummaryGeoDownloadDialogBody}
      </ConfirmActionDialog>

      {speechDownloadPrompt ? (
        <SpeechModelDownloadDialog
          speechMissing={speechDownloadPrompt.speechMissing}
          offerTextEmbed={speechDownloadPrompt.offerTextEmbed}
          excludeTextEmbedByDefault={speechDownloadPrompt.excludeTextEmbedByDefault}
          onCancel={cancelSpeechDownload}
          onConfirm={(excludeTextEmbed) => void confirmSpeechDownload(excludeTextEmbed)}
        />
      ) : null}

      <PipelineOnboardingModal
        open={onboardingOpen}
        initialSlideId={onboardingSlideId}
        onClose={() => setOnboardingOpen(false)}
      />
    </div>
  );
}
