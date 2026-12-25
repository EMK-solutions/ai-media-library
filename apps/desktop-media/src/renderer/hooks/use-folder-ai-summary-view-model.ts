import { useEffect, useState, type ComponentProps } from "react";
import type { FolderTreeQuickScanBreakdown } from "../../shared/ipc";
import type { DesktopFolderAiSummaryDashboard } from "../components/folder-ai-summary/DesktopFolderAiSummaryDashboard";
import type { FaceDetectionRunScope } from "../lib/face-detection-run-scope";
import { formatFolderAiSummaryUpdatedAgo } from "../lib/folder-ai-summary-snapshot-cache";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";
import { useFolderAiFailedList, type FolderAiFailedListState } from "./use-folder-ai-failed-list";
import { useFolderAiSummaryAutoRefresh } from "./use-folder-ai-summary-auto-refresh";
import { useFolderAiSummaryFolderScan } from "./use-folder-ai-summary-folder-scan";
import { useFolderAiSummaryGeoPlay } from "./use-folder-ai-summary-geo-play";
import { useFolderAiSummaryLoader } from "./use-folder-ai-summary-loader";
import { useFolderAiSummaryPipelineActions } from "./use-folder-ai-summary-pipeline-actions";
import { useFolderAiSummaryReportState } from "./use-folder-ai-summary-report-state";
import { useFolderAiSummaryTables, type FolderAiSummaryTables } from "./use-folder-ai-summary-tables";
import { useFolderAiSummaryTabs, type FolderAiSummaryTabs } from "./use-folder-ai-summary-tabs";
import { usePipelineOnboarding, type PipelineOnboardingState } from "./use-pipeline-onboarding";

type RunPipeline = (folderPath: string, recursive: boolean, overrideExisting: boolean) => Promise<void> | void;

export interface FolderAiSummaryViewOptions {
  folderPath: string;
  onBackToPhotos: () => void;
  onRunSemanticPipeline?: RunPipeline;
  onRunFacePipeline?: (
    folderPath: string,
    recursive: boolean,
    overrideExisting: boolean,
    scope?: FaceDetectionRunScope,
  ) => Promise<void> | void;
  onRunPhotoPipeline?: RunPipeline;
  /** Same as sidebar row menu "Dashboard" for the given path. */
  onOpenFolderSummary?: (folderPath: string) => void;
  onOpenRotationReview?: (folderPath: string, includeSubfolders: boolean) => void;
}

/** Everything a layout of the dashboard shows and can start. A layout only decides how it looks. */
export interface FolderAiSummaryViewModel {
  folderPath: string;
  title: string;
  /** Age of the numbers. Null while they load or failed to load. */
  updatedText: string | null;
  error: string | null;
  /** The summary is on screen without loaded numbers. */
  summaryPending: boolean;
  /** The numbers are loaded, so the tabs show. */
  tabsVisible: boolean;
  refreshing: boolean;
  tabs: FolderAiSummaryTabs;
  failedList: FolderAiFailedListState;
  dashboard: ComponentProps<typeof DesktopFolderAiSummaryDashboard>;
  tables: FolderAiSummaryTables;
  quickScanBreakdown: FolderTreeQuickScanBreakdown | null;
  hasSubfolders: boolean;
  onRefresh: () => void;
  onClose: () => void;
}

export interface FolderAiSummaryDialogsModel {
  geo: Pick<
    ReturnType<typeof useFolderAiSummaryGeoPlay>,
    "geoDownloadDialogOpen" | "geoDownloadBusy" | "confirmGeoDownload" | "cancelGeoDownloadDialog"
  >;
  speech: Pick<
    ReturnType<typeof useFolderAiSummaryPipelineActions>,
    "speechDownloadPrompt" | "confirmSpeechDownload" | "cancelSpeechDownload"
  >;
  onboarding: PipelineOnboardingState;
}

/** Data, jobs and dialogs of the folder dashboard, shared by all of its layouts. */
export function useFolderAiSummaryViewModel(options: FolderAiSummaryViewOptions): {
  model: FolderAiSummaryViewModel;
  dialogs: FolderAiSummaryDialogsModel;
} {
  const { folderPath, onOpenFolderSummary, onOpenRotationReview } = options;
  const childrenCount = useDesktopStore((state) => state.childrenByPath[folderPath]?.length ?? 0);
  const folderScanOutdatedAfterDays = useDesktopStore(
    (state) => state.folderScanningSettings.markFolderScanOutdatedAfterDays,
  );
  const detectLocationFromGps = useDesktopStore((state) => state.folderScanningSettings.detectLocationFromGps);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const report = useFolderAiSummaryReportState(folderPath);
  const load = useFolderAiSummaryLoader(folderPath, report);
  useFolderAiSummaryAutoRefresh(folderPath, report, load);
  const { folderScanPending, runFolderScan } = useFolderAiSummaryFolderScan(folderPath, load);
  const onboarding = usePipelineOnboarding();
  const tabs = useFolderAiSummaryTabs(folderPath);
  const failedList = useFolderAiFailedList();
  const pipelines = useFolderAiSummaryPipelineActions(options);
  const { actionPendingPipeline, runPipelineForFolderWithSubfolders, runFaceDetection } = pipelines;

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const { overviewLoading, folderScanLoading, coverageLoading, error, overviewReport, summaryComputedAtMs } = report;
  const loading = overviewLoading || folderScanLoading || coverageLoading;
  const hasSubfolders =
    childrenCount > 0 ||
    (overviewReport ? overviewReport.hasDirectSubfolders || overviewReport.subfolders.length > 0 : false);
  const coverage = hasSubfolders ? report.selectedWithSubfolders : report.selectedDirectOnly;
  const overview = hasSubfolders ? overviewReport?.selectedWithSubfolders : overviewReport?.selectedDirectOnly;
  const geo = useFolderAiSummaryGeoPlay({
    folderPath,
    hasSubfolders,
    dashboardOverview: overview,
    folderScanLoading,
    overviewLoading,
    folderScanOutdatedAfterDays,
    detectLocationFromGps,
    load: () => load("refresh"),
  });

  const isFailedListView = failedList.context !== null;
  const loaded = !loading && Boolean(report.selectedWithSubfolders && report.selectedDirectOnly && coverage);
  const tabsVisible = loaded && !error && !isFailedListView;
  const onRunPipeline = (pipeline: SummaryPipelineKind): void => void runPipelineForFolderWithSubfolders(pipeline);
  const tables = useFolderAiSummaryTables({
    folderPath,
    activeTab: tabs.activeTab,
    enabled: tabsVisible,
    actionPendingPipeline,
    onRunPipeline,
    onOpenFolderSummary,
    onOpenFailedList: failedList.open,
    onOpenRotationReview,
  });

  const pendingDashboard: FolderAiSummaryViewModel["dashboard"] = {
    coverage: coverage ?? undefined,
    overview,
    overviewLoading: overviewLoading || !overview,
    folderScanLoading: folderScanLoading || !overview,
    coverageLoading: coverageLoading || !coverage,
    hasSubfolders,
  };
  const dashboard: FolderAiSummaryViewModel["dashboard"] = !tabsVisible
    ? pendingDashboard
    : {
        ...pendingDashboard,
        actionPendingPipeline,
        onRunPipeline,
        onRunFaceDetection: (scope) => void runFaceDetection(scope),
        actionPendingGeoLocation: geo.geoPlayPending,
        onRunGeoLocation:
          (coverage?.geo.locationDetails.totalWithGps ?? 0) > 0 ? () => void geo.runGeoLocation() : undefined,
        lockFolderScanInteraction: geo.geoPlayPending,
        lockGeoLocationInteraction: folderScanPending,
        onOpenPipelineInfo: onboarding.openFor,
        onViewRotationResults:
          (coverage?.rotation.issueCount ?? 0) > 0 && onOpenRotationReview
            ? () => onOpenRotationReview(folderPath, true)
            : undefined,
        actionPendingFolderScan: folderScanPending,
        onRunFolderScan: (scope) => void runFolderScan(scope),
      };

  const summaryTitle = hasSubfolders ? UI_TEXT.folderAiSummaryTreeTitle : UI_TEXT.folderAiSummaryFolderTitle;
  return {
    model: {
      folderPath,
      title: isFailedListView ? UI_TEXT.folderAiSummaryFailedListTitle : summaryTitle,
      updatedText:
        summaryComputedAtMs != null && !loading && !error
          ? formatFolderAiSummaryUpdatedAgo(summaryComputedAtMs, nowMs)
          : null,
      error,
      summaryPending: !error && !isFailedListView && !loaded,
      tabsVisible,
      refreshing: loading || (isFailedListView && failedList.loading),
      tabs,
      failedList,
      dashboard,
      tables,
      quickScanBreakdown: report.quickScanBreakdown,
      hasSubfolders,
      onRefresh: () => {
        if (isFailedListView) return failedList.reload();
        void load("refresh");
        tables.refresh();
      },
      onClose: options.onBackToPhotos,
    },
    dialogs: {
      geo,
      speech: pipelines,
      onboarding,
    },
  };
}
