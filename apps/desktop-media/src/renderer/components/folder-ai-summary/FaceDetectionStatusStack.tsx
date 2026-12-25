import { Loader2, Play } from "lucide-react";
import type { ReactElement } from "react";
import type { FolderAiCoverageReport, FolderAiPipelineCounts } from "../../../shared/ipc";
import { PipelineStatusCell } from "../DesktopFolderAiPipelineStatusCell";
import {
  EMPTY_FACE_PIPELINE,
  FACE_KIND_ABSENT_MARK,
  faceKindsNeedRun,
  resolveFaceKinds,
  videoFaceDashIsOff,
} from "../../lib/face-kind-coverage";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import type { SummaryPipelineKind } from "../../types/folder-ai-summary-types";
import { buttonClass } from "../ui/button-class";

const FACE_RUN_LABEL = "Run face detection for this folder and sub-folders";

function CountLine({
  label,
  total,
  dashTitle,
}: {
  label: string;
  total: number;
  dashTitle?: string;
}): ReactElement {
  return (
    <>
      <span className="text-muted-foreground">{label}</span>
      {total > 0 ? (
        <span>{formatGroupedInt(total)}</span>
      ) : (
        <span className="text-muted-foreground" title={dashTitle}>
          {FACE_KIND_ABSENT_MARK}
        </span>
      )}
    </>
  );
}

export function FaceMediaCountStack({
  coverage,
  videoFileCount,
}: {
  coverage: FolderAiCoverageReport;
  videoFileCount: number;
}): ReactElement {
  const kinds = resolveFaceKinds(coverage);
  const videoTotal = kinds.videosInScope ? kinds.videos.totalImages : 0;
  const videoDashTitle = videoFaceDashIsOff(kinds, videoFileCount) ? UI_TEXT.folderAiSummaryFaceVideosOff : undefined;
  return (
    <div className="grid grid-cols-[max-content_max-content] justify-end gap-x-3 gap-y-1.5">
      <CountLine label={UI_TEXT.folderAiSummaryColumnImages} total={kinds.images.totalImages} />
      <CountLine label={UI_TEXT.folderAiSummaryColumnVideos} total={videoTotal} dashTitle={videoDashTitle} />
    </div>
  );
}

function absentTitle(total: number, dashTitle: string | undefined): string | undefined {
  if (total > 0) return undefined;
  return dashTitle ?? "";
}

/** One line, as high as the count line of the same media kind. */
function StatusKind({
  label,
  pipeline,
  emptyTitle,
  onOpenFailedList,
}: {
  label: string;
  pipeline: FolderAiPipelineCounts;
  emptyTitle?: string;
  onOpenFailedList?: () => void;
}): ReactElement {
  return (
    <div className="flex h-5 items-center" role="group" aria-label={label}>
      <PipelineStatusCell
        pipeline={pipeline}
        suppressRunAction
        emptyTitle={emptyTitle}
        onOpenFailedList={onOpenFailedList}
      />
    </div>
  );
}

export function FaceDetectionStatusStack({
  coverage,
  videoFileCount,
  showRunAction = false,
  onRunPipeline,
  actionPending = false,
  onOpenFailedList,
}: {
  coverage: FolderAiCoverageReport;
  videoFileCount: number;
  showRunAction?: boolean;
  onRunPipeline?: (pipeline: SummaryPipelineKind) => void;
  actionPending?: boolean;
  onOpenFailedList?: () => void;
}): ReactElement {
  const kinds = resolveFaceKinds(coverage);
  const videos = kinds.videosInScope ? kinds.videos : EMPTY_FACE_PIPELINE;
  const videoDashTitle = videoFaceDashIsOff(kinds, videoFileCount) ? UI_TEXT.folderAiSummaryFaceVideosOff : undefined;
  const canRun = showRunAction && faceKindsNeedRun(kinds) && Boolean(onRunPipeline);
  return (
    <div className="flex items-start gap-2">
      <div className="flex flex-col gap-1.5">
        <StatusKind
          label={UI_TEXT.folderAiSummaryColumnImages}
          pipeline={kinds.images}
          emptyTitle={absentTitle(kinds.images.totalImages, undefined)}
          onOpenFailedList={kinds.images.failedCount > 0 ? onOpenFailedList : undefined}
        />
        <StatusKind
          label={UI_TEXT.folderAiSummaryColumnVideos}
          pipeline={videos}
          emptyTitle={absentTitle(videos.totalImages, videoDashTitle)}
          onOpenFailedList={videos.failedCount > 0 ? onOpenFailedList : undefined}
        />
      </div>
      {canRun ? (
        <button
          type="button"
          className={buttonClass({ size: "iconSm", className: "text-muted-foreground" })}
          onClick={() => onRunPipeline?.("face")}
          disabled={actionPending}
          title={FACE_RUN_LABEL}
          aria-label={FACE_RUN_LABEL}
        >
          {actionPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
        </button>
      ) : null}
    </div>
  );
}
