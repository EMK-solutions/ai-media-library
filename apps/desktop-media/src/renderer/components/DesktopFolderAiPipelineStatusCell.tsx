import { Check, Loader2, Play } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import type { FolderAiPipelineCounts } from "../../shared/ipc";
import { pipelineHasPendingWork } from "../lib/face-kind-coverage";
import { formatGroupedInt, formatPartialPercent } from "../lib/folder-ai-summary-formatters";
import { cn } from "../lib/cn";
import { UI_TEXT } from "../lib/ui-text";
import {
  failedCountLabel,
  pipelineWorkStatus,
  workStatusLabel,
  workStatusTextClass,
  type WorkStatus,
} from "../lib/work-status";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";
import { buttonClass } from "./ui/button-class";

const STATUS_TITLE: Record<Exclude<WorkStatus, "empty">, string> = {
  notStarted: UI_TEXT.folderAiSummaryStatusNotDone,
  inProgress: UI_TEXT.folderAiSummaryStatusPartial,
  attention: UI_TEXT.folderAiSummaryStatusDone,
  failed: UI_TEXT.folderAiSummaryStatusNotDone,
  done: UI_TEXT.folderAiSummaryStatusDone,
};

interface FailedLineProps {
  failedCount: number;
  totalImages: number;
  onOpenFailedList?: () => void;
}

function FailedLine({ failedCount, totalImages, onOpenFailedList }: FailedLineProps): ReactElement | null {
  const label = failedCountLabel(failedCount);
  if (!label || totalImages <= 0) return null;
  if (onOpenFailedList) {
    return (
      <button
        type="button"
        data-failed-count=""
        className="whitespace-nowrap border-0 bg-transparent p-0 text-xs text-destructive hover:bg-transparent hover:underline"
        title={UI_TEXT.folderAiSummaryFailedListOpen}
        aria-label={`${UI_TEXT.folderAiSummaryFailedListOpen}: ${formatGroupedInt(failedCount)}`}
        onClick={onOpenFailedList}
      >
        {label}
      </button>
    );
  }
  return (
    <span
      data-failed-count=""
      className="whitespace-nowrap text-xs text-destructive"
      title={UI_TEXT.folderAiSummaryStatusFailedCorrupt}>
      {label}
    </span>
  );
}

interface PipelineStatusCellProps {
  pipeline: FolderAiPipelineCounts;
  actionPipeline?: SummaryPipelineKind;
  onRunPipeline?: (pipeline: SummaryPipelineKind) => void;
  actionPending?: boolean;
  onOpenFailedList?: () => void;
  /** Shown under the status row. */
  belowStatus?: ReactNode;
  /** Face detection renders one shared Play control beside both media kinds. */
  suppressRunAction?: boolean;
  /** Title for the em dash shown when this pipeline has no files. */
  emptyTitle?: string;
  /** Keeps Play visible but inactive, for example before the speech model is downloaded. */
  playDisabled?: boolean;
  playDisabledTitle?: string;
  /** Speech columns show the colored percent alone. */
  hideProcessedCount?: boolean;
}

export function PipelineStatusCell({
  pipeline,
  actionPipeline,
  onRunPipeline,
  actionPending = false,
  onOpenFailedList,
  belowStatus,
  suppressRunAction = false,
  emptyTitle,
  playDisabled = false,
  playDisabledTitle,
  hideProcessedCount = false,
}: PipelineStatusCellProps): ReactElement {
  const failedLine = (
    <FailedLine failedCount={pipeline.failedCount} totalImages={pipeline.totalImages} onOpenFailedList={onOpenFailedList} />
  );
  const total = pipeline.totalImages;
  const canRunPipelineAction = !suppressRunAction && Boolean(actionPipeline && onRunPipeline) && pipelineHasPendingWork(pipeline);
  const pipelineActionLabel =
    actionPipeline === "semantic"
      ? "Run AI search index for this folder and sub-folders"
      : actionPipeline === "face"
        ? "Run face detection for this folder and sub-folders"
        : actionPipeline === "photo"
          ? "Run Analysis and data extraction for this folder and sub-folders"
          : actionPipeline === "rotation"
            ? "Analyze image rotation for this folder and sub-folders"
            : actionPipeline === "speech"
              ? "Run video speech to text for this folder and sub-folders"
              : "Run pipeline for this folder and sub-folders";
  const actionTitle = playDisabled && playDisabledTitle ? playDisabledTitle : pipelineActionLabel;
  const actionButton = canRunPipelineAction ? (
    <button
      type="button"
      className={buttonClass({ size: "iconSm", className: "-my-0.5 text-muted-foreground" })}
      onClick={() => onRunPipeline?.(actionPipeline as SummaryPipelineKind)}
      disabled={actionPending || playDisabled}
      title={actionTitle}
      aria-label={actionTitle}
    >
      {actionPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
    </button>
  ) : null;

  const status = pipelineWorkStatus(pipeline);
  if (status === "empty") {
    return (
      <span
        className="text-muted-foreground"
        title={emptyTitle === undefined ? UI_TEXT.folderAiSummaryStatusNotDone : emptyTitle || undefined}
      >
        {workStatusLabel(status)}
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col items-start gap-0.5" title={STATUS_TITLE[status]}>
      <span className="inline-flex min-h-5 flex-wrap items-center gap-x-2">
        <span className={cn("inline-flex items-center gap-1 whitespace-nowrap", workStatusTextClass(status))}>
          {status === "done" ? <Check size={16} aria-hidden="true" /> : null}
          {workStatusLabel(status, { percent: formatPartialPercent(pipeline.doneCount, total) })}
          {status === "inProgress" && !hideProcessedCount ? (
            <span className="text-xs">({formatGroupedInt(pipeline.doneCount)})</span>
          ) : null}
        </span>
        {failedLine}
        {actionButton}
      </span>
      {belowStatus}
    </span>
  );
}
