import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { SummaryActionCard } from "./SummaryActionCard";
import { SummaryCardDetailToggle } from "./SummaryCardDetailToggle";
import { SummaryCardSettingsMenu } from "./SummaryCardSettingsMenu";
import { SummaryCardStatusStack } from "./SummaryCardStatusStack";
import type { SummaryCardDetailLevel } from "../../../shared/ipc";
import type { SummaryCardToneMode } from "../folder-ai-summary/summary-card-formatters";
import type { SummaryStatusTone } from "./summary-card-types";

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
  savedDetailLevel,
  onSaveDetailLevel,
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
  /** Persisted choice shown as the menu check. Independent of the title-row toggle. */
  savedDetailLevel?: SummaryCardDetailLevel;
  onSaveDetailLevel?: (level: SummaryCardDetailLevel) => void;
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
      headerMode="settings"
      titleAction={
        onDetailLevelChange ? (
          <SummaryCardDetailToggle level={detailLevel ?? "summary"} onChange={onDetailLevelChange} />
        ) : undefined
      }
      headerSlot={
        <SummaryCardSettingsMenu
          toneMode={toneMode}
          onToneModeChange={onToneModeChange}
          detailLevel={savedDetailLevel}
          onDetailLevelChange={onSaveDetailLevel}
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
