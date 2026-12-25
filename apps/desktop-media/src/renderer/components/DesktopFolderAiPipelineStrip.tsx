import { useCallback, useEffect, useState, type Dispatch, type ReactElement, type SetStateAction } from "react";
import { BarChart3, Camera, Loader2, RefreshCw, Video } from "lucide-react";
import type { ThumbnailMediaKindQuickFilter, ThumbnailQuickFilterState } from "@emk/media-metadata-core";
import type { FolderAiCoverageReport } from "../../shared/ipc";
import { cn } from "../lib/cn";
import { formatPartialPercent } from "../lib/folder-ai-summary-formatters";
import { photoStripStatus } from "../lib/pipeline-strip-status";
import { UI_TEXT } from "../lib/ui-text";
import { failedCountLabel, pipelineWorkStatus, workStatusLabel, type WorkStatus } from "../lib/work-status";
import { useDesktopStore } from "../stores/desktop-store";
import { FolderMediaKindCountChip } from "./FolderMediaKindCountChip";
import { buttonClass } from "./ui/button-class";
import { StatusDot } from "./ui/status-dot";

const EMPTY_PIPELINE: FolderAiCoverageReport["photo"] = {
  doneCount: 0,
  failedCount: 0,
  totalImages: 0,
  label: "empty",
};

/**
 * One job: dot, name and value. A finished job shows only the green dot and one that has not started
 * only the empty circle. Screen readers hear "done" and "not started". The strip shows jobs only for a folder
 * with photos, so missing counts mean that nothing was started.
 */
function PipelineStripEntry({
  name,
  title = name,
  pipeline,
  dotStatus,
  loading,
}: {
  name: string;
  title?: string;
  pipeline: FolderAiCoverageReport["photo"];
  /** Color of the dot, when it differs from the status of the counts. */
  dotStatus?: WorkStatus;
  loading: boolean;
}): ReactElement {
  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5" title={title} data-status="loading">
        <Loader2 size={16} aria-hidden="true" className="shrink-0 animate-spin" />
        {name}
      </span>
    );
  }
  const countsStatus = pipelineWorkStatus(pipeline);
  const status = countsStatus === "empty" ? "notStarted" : countsStatus;
  const dot = dotStatus === undefined || dotStatus === "empty" ? status : dotStatus;
  const failed = status === "failed" ? null : failedCountLabel(pipeline.failedCount);
  const value = workStatusLabel(status, {
    percent: formatPartialPercent(pipeline.doneCount, pipeline.totalImages),
  }).toLowerCase();
  return (
    <span className="inline-flex items-center gap-1.5" title={`${title}: ${value}`} data-status={dot}>
      <StatusDot status={dot} />
      {`${name} `}
      <span
        className={cn(
          (status === "done" || status === "notStarted") && "sr-only",
          status === "inProgress" && "font-semibold tabular-nums text-foreground",
          status === "failed" && "text-destructive",
        )}
      >
        {value}
      </span>
      {failed ? (
        <span data-failed-count="" className="text-destructive">
          {failed}
        </span>
      ) : null}
    </span>
  );
}

interface DesktopFolderAiPipelineStripProps {
  folderPath: string | null;
  imagesCount: number;
  videosCount: number;
  /** Bumps when jobs complete so the strip refetches coverage. */
  refreshKey: string;
  onOpenFolderAiSummary: (folderPath: string) => void;
  quickFilters: ThumbnailQuickFilterState;
  setQuickFilters: Dispatch<SetStateAction<ThumbnailQuickFilterState>>;
}

export function DesktopFolderAiPipelineStrip({
  folderPath,
  imagesCount,
  videosCount,
  refreshKey,
  onOpenFolderAiSummary,
  quickFilters,
  setQuickFilters,
}: DesktopFolderAiPipelineStripProps): ReactElement | null {
  const [coverage, setCoverage] = useState<FolderAiCoverageReport | null>(null);
  const [loading, setLoading] = useState(false);
  const photoPendingTint = useDesktopStore((s) => s.photoAnalysisSettings.folderIconWhenPhotoAnalysisPending);
  const debugPhotoAi =
    typeof process !== "undefined" && process.env?.EMK_DEBUG_PHOTO_AI === "1";

  const load = useCallback(async () => {
    if (!folderPath) {
      setCoverage(null);
      return;
    }
    const t0 = Date.now();
    setLoading(true);
    try {
      if (debugPhotoAi) {
        console.log(
          `[folder-ai][renderer] getFolderAiCoverage START folder="${folderPath}" recursive=false`,
        );
      }
      const report = await window.desktopApi.getFolderAiCoverage(folderPath, false);
      setCoverage(report);
      if (debugPhotoAi) {
        console.log(
          `[folder-ai][renderer] getFolderAiCoverage OK folder="${folderPath}" total=${report.totalImages} durationMs=${Date.now() - t0}`,
        );
      }
    } catch (error) {
      setCoverage(null);
      if (debugPhotoAi) {
        console.log(
          `[folder-ai][renderer][error] getFolderAiCoverage FAILED folder="${folderPath}" durationMs=${Date.now() - t0} error="${error instanceof Error ? error.message : String(error)}"`,
        );
      }
    } finally {
      setLoading(false);
    }
  }, [folderPath]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    if (quickFilters.mediaKind == null || (imagesCount > 0 && videosCount > 0)) {
      return;
    }
    setQuickFilters((prev) => (prev.mediaKind == null ? prev : { ...prev, mediaKind: null }));
  }, [imagesCount, quickFilters.mediaKind, setQuickFilters, videosCount]);

  const toggleMediaKind = (kind: ThumbnailMediaKindQuickFilter): void => {
    if (imagesCount <= 0 || videosCount <= 0) {
      return;
    }
    setQuickFilters((prev) => ({
      ...prev,
      mediaKind: prev.mediaKind === kind ? null : kind,
    }));
  };

  if (!folderPath) {
    return null;
  }

  const hasDirectMedia = imagesCount + videosCount > 0;
  const showPipelines = imagesCount > 0;
  const photoDotStatus = coverage ? photoStripStatus(coverage, photoPendingTint) : undefined;

  return (
    <div
      className="text-sm text-muted-foreground"
      role="group"
      aria-label={UI_TEXT.folderAiPipelineStripLabel}
      aria-busy={loading}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FolderMediaKindCountChip
          kind="video"
          count={videosCount}
          otherKindCount={imagesCount}
          selected={quickFilters.mediaKind === "video"}
          icon={<Video size={24} aria-hidden="true" />}
          onToggle={toggleMediaKind}
        />
        <FolderMediaKindCountChip
          kind="image"
          count={imagesCount}
          otherKindCount={videosCount}
          selected={quickFilters.mediaKind === "image"}
          icon={<Camera size={24} aria-hidden="true" />}
          onToggle={toggleMediaKind}
        />
        {showPipelines ? (
          <>
            <PipelineStripEntry
              name={UI_TEXT.folderAiSummaryColumnSemantic}
              pipeline={coverage?.semantic ?? EMPTY_PIPELINE}
              loading={loading}
            />
            <PipelineStripEntry
              name={UI_TEXT.folderAiSummaryColumnFace}
              pipeline={coverage?.face ?? EMPTY_PIPELINE}
              loading={loading}
            />
            <PipelineStripEntry
              name={UI_TEXT.folderAiPipelineStripPhoto}
              title={UI_TEXT.folderAiSummaryColumnPhoto}
              pipeline={coverage?.photo ?? EMPTY_PIPELINE}
              dotStatus={photoDotStatus}
              loading={loading}
            />
          </>
        ) : null}
        <span className="ml-auto inline-flex items-center gap-1">
          {hasDirectMedia ? (
            <button
              type="button"
              className={buttonClass({ size: "sm" })}
              onClick={() => onOpenFolderAiSummary(folderPath)}
              title={UI_TEXT.folderAiSummaryActionOpen}
              aria-label={UI_TEXT.folderAiSummaryActionOpen}
            >
              <BarChart3 size={14} aria-hidden="true" />
              {UI_TEXT.folderAiSummaryActionShort}
            </button>
          ) : null}
          <button
            type="button"
            className={buttonClass({ variant: "ghost", size: "iconSm" })}
            onClick={() => void load()}
            title={UI_TEXT.folderAiSummaryRefresh}
            aria-label={UI_TEXT.folderAiSummaryRefresh}
          >
            <RefreshCw size={14} aria-hidden="true" className={loading ? "animate-spin" : undefined} />
          </button>
        </span>
      </div>
      {!loading && !coverage && imagesCount > 0 ? (
        <span className="mt-1 block text-xs">{UI_TEXT.folderAiPipelineStripUnavailable}</span>
      ) : null}
    </div>
  );
}
