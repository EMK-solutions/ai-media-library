import { Check, Loader2, Play } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import type { FolderAiPipelineCounts } from "../../../shared/ipc";
import { pipelineHasPendingWork } from "../../lib/face-kind-coverage";
import {
  formatGroupedInt,
  formatPartialPercent,
  pipelineIsComplete,
} from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import type { SummaryPipelineKind } from "../../types/folder-ai-summary-types";

interface FailedLineProps {
  failedCount: number;
  totalImages: number;
  onOpenFailedList?: () => void;
}

export function PipelineStatusFailedLine({
  pipeline,
  onOpenFailedList,
}: {
  pipeline: FolderAiPipelineCounts;
  onOpenFailedList?: () => void;
}): ReactElement | null {
  return (
    <FailedLine failedCount={pipeline.failedCount} totalImages={pipeline.totalImages} onOpenFailedList={onOpenFailedList} />
  );
}

function FailedLine({ failedCount, totalImages, onOpenFailedList }: FailedLineProps): ReactElement | null {
  if (failedCount <= 0 || totalImages <= 0) return null;
  if (onOpenFailedList) {
    return (
      <button
        type="button"
        className="m-0 block cursor-pointer border-0 bg-transparent p-0 text-[11px] leading-snug text-destructive shadow-none"
        title={UI_TEXT.folderAiSummaryFailedListOpen}
        aria-label={`${UI_TEXT.folderAiSummaryFailedListOpen}: ${formatGroupedInt(failedCount)}`}
        onClick={onOpenFailedList}
      >
        {UI_TEXT.folderAiSummaryStatusFailed}: {formatGroupedInt(failedCount)}
      </button>
    );
  }
  return (
    <span className="block text-[11px] leading-snug text-destructive" title={UI_TEXT.folderAiSummaryStatusFailedCorrupt}>
      {UI_TEXT.folderAiSummaryStatusFailed}: {formatGroupedInt(failedCount)}
    </span>
  );
}

interface PipelineStatusCellProps {
  pipeline: FolderAiPipelineCounts;
  actionPipeline?: SummaryPipelineKind;
  onRunPipeline?: (pipeline: SummaryPipelineKind) => void;
  actionPending?: boolean;
  onOpenFailedList?: () => void;
  /** Shown after the status row (check / partial / not done) and before the failed line, if any */
  betweenStatusAndFailed?: ReactNode;
  /** Face detection renders one shared Play control beside both media kinds. */
  suppressRunAction?: boolean;
  /** Face detection places the failed count on the count row, not under the icon. */
  suppressFailedLine?: boolean;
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
  betweenStatusAndFailed,
  suppressRunAction = false,
  suppressFailedLine = false,
  emptyTitle,
  playDisabled = false,
  playDisabledTitle,
  hideProcessedCount = false,
}: PipelineStatusCellProps): ReactElement {
  const failedLine = suppressFailedLine ? null : (
    <FailedLine failedCount={pipeline.failedCount} totalImages={pipeline.totalImages} onOpenFailedList={onOpenFailedList} />
  );
  const total = pipeline.totalImages;
  const noPendingWork = pipelineIsComplete(pipeline);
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
      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-transparent p-0 text-muted-foreground shadow-none transition-colors duration-150 hover:border-indigo-500 hover:bg-[#1e2a40] disabled:cursor-not-allowed disabled:opacity-50"
      onClick={() => onRunPipeline?.(actionPipeline as SummaryPipelineKind)}
      disabled={actionPending || playDisabled}
      title={actionTitle}
      aria-label={actionTitle}
    >
      {actionPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
    </button>
  ) : null;

  if ((pipeline.label === "done" || (pipeline.label === "partial" && noPendingWork)) && total > 0) {
    return (
      <span className="inline-flex flex-col items-start gap-0.5 text-[hsl(var(--success))]" title={UI_TEXT.folderAiSummaryStatusDone}>
        <Check size={24} aria-hidden="true" />
        {betweenStatusAndFailed}
        {failedLine}
      </span>
    );
  }

  if (pipeline.label === "partial" && total > 0) {
    const percentLabel = formatPartialPercent(pipeline.doneCount, total);
    return (
      <span className="inline-flex flex-col items-start gap-0.5 text-foreground" title={UI_TEXT.folderAiSummaryStatusPartial}>
        <span className="inline-flex min-h-6 items-center gap-1.5 text-amber-400">
          <span className="inline-flex items-baseline gap-[0.35em] whitespace-nowrap">
            <span className="text-base font-semibold leading-none">{percentLabel}</span>
            {hideProcessedCount ? null : (
              <span className="text-[11px] opacity-90">({formatGroupedInt(pipeline.doneCount)})</span>
            )}
          </span>
          {actionButton}
        </span>
        {betweenStatusAndFailed}
        {failedLine}
      </span>
    );
  }

  if (pipeline.label === "not_done" && pipeline.totalImages > 0) {
    return (
      <span className="inline-flex flex-col items-start gap-0.5 text-[15px] tracking-wide text-destructive" title={UI_TEXT.folderAiSummaryStatusNotDone}>
        <span className="inline-flex min-h-6 items-center gap-1.5">
          <span>—</span>
          {actionButton}
        </span>
        {betweenStatusAndFailed}
        {failedLine}
      </span>
    );
  }

  return (
    <span
      className="text-[15px] tracking-wide text-muted-foreground"
      title={emptyTitle === undefined ? UI_TEXT.folderAiSummaryStatusNotDone : emptyTitle || undefined}
    >
      —
    </span>
  );
}
