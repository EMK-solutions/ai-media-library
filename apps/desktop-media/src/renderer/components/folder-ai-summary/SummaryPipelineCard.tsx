import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import type { FolderAiPipelineCounts } from "../../../shared/ipc";
import { formatCoveragePercent } from "../../lib/folder-ai-summary-formatters";
import { pipelineWorkStatus, workStatusLabel } from "../../lib/work-status";
import type { SummaryPipelineKind } from "../../types/folder-ai-summary-types";
import { JobActionButton } from "./JobActionButton";
import { SummaryActionCard } from "./SummaryActionCard";
import { SummaryMetricGrid, type SummaryMetricGridItem } from "./SummaryMetricGrid";
import { SummaryStatusLines } from "./SummaryStatusLines";
import type { FolderAiPipelineQueueStatus } from "../../lib/folder-ai-pipeline-queue-status";

function RunButton({
  title,
  disabled,
  disabledTitle,
  queueStatus,
  onClick,
}: {
  title: string;
  disabled?: boolean;
  disabledTitle?: string;
  queueStatus: FolderAiPipelineQueueStatus;
  onClick: () => void;
}): ReactElement {
  const busyTitle =
    queueStatus === "running"
      ? `${title} is running`
      : queueStatus === "queued"
        ? `${title} is waiting in queue`
        : null;
  return (
    <JobActionButton
      title={disabled && disabledTitle ? disabledTitle : (busyTitle ?? "Run")}
      ariaLabel={busyTitle ?? `Run ${title}`}
      state={queueStatus ?? "idle"}
      disabled={disabled}
      onClick={onClick}
    />
  );
}

/** Extra detail beside the status lines. It does not affect the card status. */
export interface SummaryCardDetailColumn {
  title: string;
  items: SummaryMetricGridItem[];
}

function ColumnTitle({ title }: { title: string }): ReactElement {
  return <span className="mb-1 text-sm font-medium text-foreground">{title}</span>;
}

function DetailColumn({ column }: { column: SummaryCardDetailColumn }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col items-start" role="group" aria-label={column.title}>
      <ColumnTitle title={column.title} />
      <SummaryMetricGrid items={column.items} fitContent />
    </div>
  );
}

export function SummaryPipelineCard({
  icon: Icon,
  title,
  pipeline,
  actionPipeline,
  loading = false,
  actionPending = false,
  queueStatus = null,
  onRunPipeline,
  playDisabled = false,
  playDisabledTitle,
  completedLabel,
  issueLabel,
  itemsBeforeFailed,
  extraItems,
  titleAction,
  onInfoClick,
  onViewClick,
  viewTitle,
  headerMode,
  headerSlot,
  playSlot,
  detailColumn,
  primaryColumnTitle,
  wide = false,
}: {
  icon: LucideIcon;
  title: string;
  pipeline: FolderAiPipelineCounts;
  actionPipeline?: SummaryPipelineKind;
  loading?: boolean;
  actionPending?: boolean;
  queueStatus?: FolderAiPipelineQueueStatus;
  onRunPipeline?: (pipeline: SummaryPipelineKind) => void;
  playDisabled?: boolean;
  playDisabledTitle?: string;
  completedLabel?: string;
  issueLabel?: string;
  itemsBeforeFailed?: SummaryMetricGridItem[];
  extraItems?: SummaryMetricGridItem[];
  titleAction?: ReactNode;
  onInfoClick?: () => void;
  onViewClick?: () => void;
  viewTitle?: string;
  headerMode?: "info" | "settings";
  headerSlot?: ReactNode;
  /** Replaces the single Play button, for example a menu. */
  playSlot?: ReactNode;
  /**
   * Second column of extra detail. It does not change the card status and has none of its own.
   * When set, the card splits the body into two equal columns.
   */
  detailColumn?: SummaryCardDetailColumn;
  /** Title for the status column, shown in the two-column details layout. */
  primaryColumnTitle?: string;
  /** Takes a whole row of the dashboard. */
  wide?: boolean;
}): ReactElement {
  const status = pipelineWorkStatus(pipeline);
  const processed = Math.min(pipeline.doneCount + pipeline.failedCount, pipeline.totalImages);
  const detail = detailColumn != null && detailColumn.items.length > 0 ? detailColumn : null;
  const statusLines = (
    <SummaryStatusLines
      pipeline={pipeline}
      completedLabel={completedLabel}
      issueLabel={issueLabel}
      status={status}
      itemsBeforeFailed={itemsBeforeFailed}
      extraItems={extraItems}
    />
  );
  const actionSlot =
    playSlot ?? (actionPipeline && onRunPipeline ? (
      <RunButton
        title={title}
        disabled={playDisabled || actionPending || queueStatus !== null}
        disabledTitle={playDisabledTitle}
        queueStatus={actionPending ? "running" : queueStatus}
        onClick={() => onRunPipeline(actionPipeline)}
      />
    ) : undefined);
  return (
    <SummaryActionCard
      icon={Icon}
      title={title}
      status={status}
      statusLabel={workStatusLabel(status, { percent: formatCoveragePercent(processed, pipeline.totalImages) })}
      failedCount={pipeline.failedCount}
      loading={loading}
      progressPercent={pipeline.totalImages > 0 ? (processed / pipeline.totalImages) * 100 : undefined}
      wide={wide}
      actionSlot={actionSlot}
      titleAction={titleAction}
      headerMode={headerMode}
      headerSlot={headerSlot}
      onInfoClick={headerMode === "settings" ? undefined : onInfoClick}
      onViewClick={onViewClick}
      viewTitle={viewTitle}
    >
      {loading ? null : detail == null ? (
        statusLines
      ) : (
        <div className="grid w-full grid-cols-2 items-start gap-x-8">
          <div
            className="flex min-w-0 flex-col items-start"
            role="group"
            aria-label={primaryColumnTitle ?? "Status"}
          >
            {primaryColumnTitle ? <ColumnTitle title={primaryColumnTitle} /> : null}
            {statusLines}
          </div>
          <DetailColumn column={detail} />
        </div>
      )}
    </SummaryActionCard>
  );
}
