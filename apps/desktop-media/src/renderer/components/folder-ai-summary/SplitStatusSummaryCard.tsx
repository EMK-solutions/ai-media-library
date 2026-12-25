import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { SummaryActionCard } from "./SummaryActionCard";
import { SummaryCardDetailToggle } from "./SummaryCardDetailToggle";
import { SummaryCardSettingsMenu } from "./SummaryCardSettingsMenu";
import type { SummaryCardDetailLevel } from "../../../shared/ipc";
import type { WorkStatus } from "../../lib/work-status";
import type { SummaryCardToneMode } from "./summary-card-formatters";

/**
 * Wide card for a job with two columns. It shows one status for both columns, and the settings
 * menu says how that status is chosen. Callers supply the columns as children.
 */
export function SplitStatusSummaryCard({
  icon,
  title,
  status,
  statusLabel,
  failedCount,
  loading = false,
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
  status: WorkStatus;
  statusLabel: string;
  failedCount?: number;
  loading?: boolean;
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
  return (
    <SummaryActionCard
      icon={icon}
      title={title}
      status={status}
      statusLabel={statusLabel}
      failedCount={failedCount}
      loading={loading}
      wide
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
    >
      {loading ? null : children}
    </SummaryActionCard>
  );
}
