import { FoldVertical, UnfoldVertical, type LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { UI_TEXT } from "../../lib/ui-text";
import { SummaryActionCard, summaryCardActionButtonClass } from "./SummaryActionCard";
import { SummaryCardSettingsMenu } from "./SummaryCardSettingsMenu";
import { SummaryCardStatusStack } from "./SummaryCardStatusStack";
import type { SummaryCardDetailLevel } from "../../../shared/ipc";
import type { SummaryCardToneMode } from "./summary-card-formatters";
import type { SummaryStatusTone } from "./summary-card-types";

const DETAIL_ICON_SIZE = 25;

function DetailLevelToggle({
  level,
  onChange,
}: {
  level: SummaryCardDetailLevel;
  onChange: (level: SummaryCardDetailLevel) => void;
}): ReactElement {
  const expanded = level === "details";
  const Icon = expanded ? FoldVertical : UnfoldVertical;
  const label = expanded ? UI_TEXT.summaryCardCollapseDetails : UI_TEXT.summaryCardExpandDetails;
  return (
    <button
      type="button"
      className={summaryCardActionButtonClass}
      title={label}
      aria-label={label}
      aria-pressed={expanded}
      onClick={() => onChange(expanded ? "summary" : "details")}
    >
      <Icon size={DETAIL_ICON_SIZE} aria-hidden="true" />
    </button>
  );
}

/**
 * Two-column summary card. The shell (icon, title, settings menu, play slot, and the
 * left status stack) stays the same. Callers supply the marks, statuses, and detail body,
 * so another pipeline can reuse the card with different data.
 */
export function SplitStatusSummaryCard({
  icon,
  title,
  tone,
  loading = false,
  primaryMark,
  primaryStatus,
  primaryCaption,
  toneMode,
  onToneModeChange,
  detailLevel,
  onDetailLevelChange,
  onInfoClick,
  actionSlot,
  children,
}: {
  icon: LucideIcon;
  title: string;
  tone: SummaryStatusTone;
  loading?: boolean;
  primaryMark?: ReactNode;
  primaryStatus: ReactNode;
  primaryCaption?: ReactNode;
  toneMode: SummaryCardToneMode;
  onToneModeChange: (mode: SummaryCardToneMode) => void;
  detailLevel?: SummaryCardDetailLevel;
  onDetailLevelChange?: (level: SummaryCardDetailLevel) => void;
  onInfoClick?: () => void;
  actionSlot?: ReactNode;
  children?: ReactNode;
}): ReactElement {
  const titleClass = title.length > 18 ? "text-2xl" : "text-[1.65rem]";
  return (
    <SummaryActionCard
      icon={icon}
      title={title}
      tone={tone}
      titleClassName={titleClass}
      contentAlign="start"
      titleAction={
        onDetailLevelChange ? (
          <DetailLevelToggle level={detailLevel ?? "details"} onChange={onDetailLevelChange} />
        ) : undefined
      }
      headerSlot={
        <SummaryCardSettingsMenu
          toneMode={toneMode}
          onToneModeChange={onToneModeChange}
          onInfoClick={onInfoClick}
        />
      }
      actionSlot={actionSlot}
      statusSlot={
        <SummaryCardStatusStack
          loading={loading}
          topRow={
            primaryMark ? (
              <span className="flex flex-col items-center gap-1">
                {primaryMark}
                {primaryStatus}
              </span>
            ) : (
              primaryStatus
            )
          }
          bottomRow={primaryCaption}
        />
      }
    >
      {loading ? null : children}
    </SummaryActionCard>
  );
}
