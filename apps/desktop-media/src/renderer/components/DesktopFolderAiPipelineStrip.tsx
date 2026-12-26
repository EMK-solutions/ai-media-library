import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactElement, type SetStateAction } from "react";
import { BarChart3, Camera, RefreshCw, Video } from "lucide-react";
import type { ThumbnailMediaKindQuickFilter, ThumbnailQuickFilterState } from "@emk/media-metadata-core";
import { folderStatusProgressFromCoverage, type FolderStatusProgress } from "../../shared/folder-status";
import { stripJobs } from "../lib/pipeline-strip-status";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import { FolderMediaKindCountChip } from "./FolderMediaKindCountChip";
import { PipelineStripEntry } from "./PipelineStripEntry";
import { buttonClass } from "./ui/button-class";

/** The counts belong to one folder, so that a folder never shows the jobs of the one before it. */
interface FolderCounts {
  folderPath: string;
  progress: FolderStatusProgress;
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
  const [counts, setCounts] = useState<FolderCounts | null>(null);
  const [loading, setLoading] = useState(false);
  /** Drops the late answer for a folder that is no longer open. */
  const requestedPathRef = useRef<string | null>(null);
  const selectedJobs = useDesktopStore((s) => s.folderScanningSettings.folderStatusJobs);
  const facesInVideos = useDesktopStore((s) => s.faceDetectionSettings.detectFacesInVideoFiles);
  const debugPhotoAi =
    typeof process !== "undefined" && process.env?.EMK_DEBUG_PHOTO_AI === "1";

  const load = useCallback(async () => {
    requestedPathRef.current = folderPath;
    if (!folderPath) {
      setCounts(null);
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
      if (requestedPathRef.current !== folderPath) return;
      setCounts({ folderPath, progress: folderStatusProgressFromCoverage(report) });
      if (debugPhotoAi) {
        console.log(
          `[folder-ai][renderer] getFolderAiCoverage OK folder="${folderPath}" total=${report.totalImages} durationMs=${Date.now() - t0}`,
        );
      }
    } catch (error) {
      if (requestedPathRef.current !== folderPath) return;
      setCounts(null);
      if (debugPhotoAi) {
        console.log(
          `[folder-ai][renderer][error] getFolderAiCoverage FAILED folder="${folderPath}" durationMs=${Date.now() - t0} error="${error instanceof Error ? error.message : String(error)}"`,
        );
      }
    } finally {
      if (requestedPathRef.current === folderPath) setLoading(false);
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
  const progress = counts?.folderPath === folderPath ? counts.progress : null;
  const jobs = stripJobs({ jobs: selectedJobs, imagesCount, videosCount, facesInVideos, progress });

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
        {jobs.map((job) => (
          <PipelineStripEntry
            key={job}
            name={UI_TEXT.folderStatusJobNames[job]}
            progress={progress?.[job] ?? null}
            loading={loading}
          />
        ))}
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
      {!loading && !progress && hasDirectMedia && selectedJobs.length > 0 ? (
        <span className="mt-1 block text-xs">{UI_TEXT.folderAiPipelineStripUnavailable}</span>
      ) : null}
    </div>
  );
}
