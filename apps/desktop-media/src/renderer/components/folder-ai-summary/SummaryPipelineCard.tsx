import { Hourglass, Loader2, Play } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import type { FolderAiPipelineCounts } from "../../../shared/ipc";
import { cn } from "../../lib/cn";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import type { SummaryPipelineKind } from "../../types/folder-ai-summary-types";
import { SummaryActionCard } from "./SummaryActionCard";
import { SummaryCardStatusStack } from "./SummaryCardStatusStack";
import { SummaryMetricGrid, type SummaryMetricGridItem } from "./SummaryMetricGrid";
import { SummaryStatusGlyph } from "./SummaryStatusGlyph";
import { SummaryStatusLines } from "./SummaryStatusLines";
import { statusTone } from "./summary-card-formatters";
import type { SummaryStatusTone } from "./summary-card-types";
import type { FolderAiPipelineQueueStatus } from "../../lib/folder-ai-pipeline-queue-status";

function PlayButton({
  title,
  tone,
  disabled,
  disabledTitle,
  queueStatus,
  onClick,
}: {
  title: string;
  tone: SummaryStatusTone;
  disabled?: boolean;
  disabledTitle?: string;
  queueStatus?: FolderAiPipelineQueueStatus;
  onClick: () => void;
}): ReactElement {
  const color =
    tone === "amber"
      ? "text-warning"
      : tone === "red"
        ? "text-destructive"
        : tone === "green"
          ? "text-muted-foreground hover:text-success"
          : "text-muted-foreground hover:text-foreground";
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-10 w-10 shrink-0 appearance-none items-center justify-center border-0 bg-transparent p-0 shadow-none outline-hidden ring-0 transition-transform duration-150 ease-out hover:scale-125 disabled:cursor-not-allowed disabled:opacity-50",
        color,
      )}
      title={
        disabled && disabledTitle
          ? disabledTitle
          : queueStatus === "running"
            ? `${title} is running`
            : queueStatus === "queued"
              ? `${title} is waiting in queue`
              : "Run"
      }
      aria-label={queueStatus === "running" ? `${title} is running` : queueStatus === "queued" ? `${title} is waiting in queue` : `Run ${title}`}
      disabled={disabled}
      onClick={onClick}
    >
      {queueStatus === "running" ? (
        <Loader2 size={25} className="animate-spin" aria-hidden="true" />
      ) : queueStatus === "queued" ? (
        <Hourglass size={25} aria-hidden="true" />
      ) : (
        <Play size={25} aria-hidden="true" />
      )}
    </button>
  );
}

/** Extra detail beside the status lines. It does not affect the card color. */
export interface SummaryCardDetailColumn {
  title: string;
  items: SummaryMetricGridItem[];
}

function ColumnTitle({ title }: { title: string }): ReactElement {
  return <span className="mb-2 flex h-7 items-center text-sm font-medium text-foreground">{title}</span>;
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
   * Second column of extra detail. It does not change the card color and has no status icon.
   * When set, the card splits the body into two equal columns.
   */
  detailColumn?: SummaryCardDetailColumn;
  /** Title for the status column, shown in the two-column details layout. */
  primaryColumnTitle?: string;
}): ReactElement {
  const tone = loading ? "neutral" : statusTone(pipeline);
  const titleClass = title.length > 18 ? "text-2xl" : "text-[1.65rem]";
  const detail = detailColumn != null && detailColumn.items.length > 0 ? detailColumn : null;
  const statusLines = (
    <SummaryStatusLines
      pipeline={pipeline}
      completedLabel={completedLabel}
      issueLabel={issueLabel}
      tone={tone}
      itemsBeforeFailed={itemsBeforeFailed}
      extraItems={extraItems}
    />
  );
  const actionSlot =
    playSlot ?? (actionPipeline && onRunPipeline ? (
      <PlayButton
        title={title}
        tone={tone}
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
      tone={tone}
      titleClassName={titleClass}
      statusSlot={
        <SummaryCardStatusStack
          loading={loading}
          topRow={<SummaryStatusGlyph pipeline={pipeline} />}
          bottomRow={
            !loading && tone === "amber" && pipeline.totalImages > 0 && pipeline.doneCount > 0
              ? formatGroupedInt(pipeline.doneCount)
              : undefined
          }
        />
      }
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
