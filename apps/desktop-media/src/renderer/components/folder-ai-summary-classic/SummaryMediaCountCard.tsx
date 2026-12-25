import { CornerDownRight, ListChecks } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import type { DateDisplayFormat, FolderScanFreshness, ScanFolderMetadataScope } from "../../../shared/ipc";
import {
  folderTreeFileScanCoverage,
  folderTreeFullScanCoverage,
  formatFolderTreeScanCoveragePercentDisplay,
  formatGroupedInt,
} from "../../lib/folder-ai-summary-formatters";
import { useSummaryCardDetailLevel } from "../../hooks/use-summary-card-detail-level";
import { UI_TEXT } from "../../lib/ui-text";
import { FolderTreeScanPlayMenu } from "./FolderTreeScanPlayMenu";
import { SummaryActionCard } from "./SummaryActionCard";
import { SummaryCardDetailToggle } from "./SummaryCardDetailToggle";
import { SummaryCardSettingsMenu } from "./SummaryCardSettingsMenu";
import { SummaryCardStatusStack } from "./SummaryCardStatusStack";
import { SummaryMetricGrid, type SummaryMetricGridItem } from "./SummaryMetricGrid";
import { PendingSpinner, SummaryCardStatusIndicator } from "./SummaryStatusPrimitives";
import { formatOldestScanLabel } from "../folder-ai-summary/summary-card-formatters";
import { folderScanCardTone } from "./classic-status-tone";
import type { SummaryStatusTone } from "./summary-card-types";

function FolderCountLabel(): ReactElement {
  return (
    <span className="inline-flex items-center gap-1 pl-4">
      <CornerDownRight size={14} aria-hidden="true" />
      <span>Folders</span>
    </span>
  );
}

export function SummaryMediaCountCard({
  icon: Icon,
  label,
  count,
  loading = false,
}: {
  icon: LucideIcon;
  label: string;
  count: number;
  loading?: boolean;
}): ReactElement {
  return (
    <section className="flex min-w-[450px] flex-1 items-center rounded-xl border border-border bg-card px-4 py-4 shadow-xs">
      <div className="flex items-center gap-4">
        <Icon size={80} className="shrink-0 text-foreground" aria-hidden="true" />
        <div>
          <p className="m-0 text-sm uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="m-0 flex min-h-10 items-center text-4xl font-semibold leading-tight text-foreground">
            {loading ? <PendingSpinner className="h-8 w-8" /> : formatGroupedInt(count)}
          </p>
        </div>
      </div>
    </section>
  );
}

export function LastDataScanCard({
  scanFreshness,
  dateFormat,
  loading = false,
  actionPending = false,
  /** Disables Play without showing this card's spinner (e.g. geo-location flow running). */
  lockInteraction = false,
  outdatedAfterDays = 30,
  hasSubfolders = true,
  onRunFolderScan,
  onInfoClick,
}: {
  scanFreshness: FolderScanFreshness;
  dateFormat: DateDisplayFormat;
  loading?: boolean;
  actionPending?: boolean;
  lockInteraction?: boolean;
  outdatedAfterDays?: number;
  hasSubfolders?: boolean;
  onRunFolderScan?: (scope: ScanFolderMetadataScope) => void;
  onInfoClick?: () => void;
}): ReactElement {
  const lastDataChange = formatOldestScanLabel(scanFreshness.lastMetadataExtractedAt, dateFormat);
  const title = hasSubfolders ? UI_TEXT.folderAiSummaryFolderTreeScanTitle : UI_TEXT.folderAiSummaryFolderScanTitle;
  const qs = scanFreshness.folderTreeQuickScan;
  const coverage = folderTreeFullScanCoverage({
    treeFoldersWithDirectMediaOnDiskCount: qs?.treeFoldersWithDirectMediaOnDiskCount ?? 0,
    treeFoldersWithMetadataFolderScanCount: qs?.treeFoldersWithMetadataFolderScanCount ?? 0,
    filesMissingFingerprintCount: qs?.filesMissingFingerprintCount ?? 0,
    foldersWithMissingFingerprintCount: qs?.foldersWithMissingFingerprintCount,
  });
  const foldersMissingFullScan = coverage.foldersMissingFullScan;
  const treeNeed = coverage.treeNeed;
  const fileCoverage = folderTreeFileScanCoverage({
    quickScanMediaFileCount: qs?.quickScanMediaFileCount ?? 0,
    fullScanMediaFileCount: qs?.fullScanMediaFileCount ?? 0,
    filesMissingFingerprintCount: qs?.filesMissingFingerprintCount ?? 0,
  });
  const filesTotal = fileCoverage.filesTotal;
  const filesCovered = fileCoverage.filesCovered;
  const filesMissingFullScan = fileCoverage.filesMissingFullScan;
  const addedChanged = qs != null ? qs.newFileCount + qs.modifiedFileCount : 0;
  const movedCount = qs?.movedFileCount ?? 0;
  const detail = useSummaryCardDetailLevel("folderScan");
  const showFolderCounts = detail.visibleLevel === "details";
  const folderCountRow = (count: number): { subLabel: ReactElement; subValue: string } | undefined =>
    showFolderCounts && count > 0 ? { subLabel: <FolderCountLabel />, subValue: formatGroupedInt(count) } : undefined;

  const filesFullyScanned = qs != null && addedChanged === 0 && filesMissingFullScan === 0;
  const filesComplete = filesFullyScanned && filesTotal > 0;

  const oldestScanMs = scanFreshness.oldestFolderScanCompletedAt
    ? new Date(scanFreshness.oldestFolderScanCompletedAt).getTime()
    : null;
  const scanIsOutdated =
    oldestScanMs != null &&
    Number.isFinite(oldestScanMs) &&
    Date.now() - oldestScanMs > outdatedAfterDays * 24 * 60 * 60 * 1000;

  const scanTone: SummaryStatusTone = folderScanCardTone({
    loading,
    hasQuickScan: qs != null,
    filesCovered,
    filesMissingFullScan,
    addedChanged,
    scanIsOutdated,
  });

  const filePercent = formatFolderTreeScanCoveragePercentDisplay(filesCovered, filesTotal, addedChanged);

  const statusCountLine =
    qs != null && filesTotal > 0
      ? (
          <span className="flex flex-col items-center">
            <span className="text-sm text-foreground">{formatGroupedInt(filesCovered)}</span>
            <span>{filesTotal === 1 ? "file" : "files"}</span>
          </span>
        )
      : undefined;

  const playToneClass = loading
    ? "text-muted-foreground hover:text-foreground"
    : scanTone === "red"
      ? "text-destructive hover:text-destructive"
      : scanTone === "amber"
        ? "text-warning hover:text-warning"
        : "text-muted-foreground hover:text-foreground";
  const gapValueClass = scanTone === "red" ? "text-destructive" : "text-warning";

  const metricItems: SummaryMetricGridItem[] = [];
  if (!loading && filesMissingFullScan > 0) {
    metricItems.push({
      label: "Files missing full scan",
      value: formatGroupedInt(filesMissingFullScan),
      ...folderCountRow(foldersMissingFullScan),
      valueClassName: gapValueClass,
    });
  }
  if (!loading && addedChanged > 0) {
    metricItems.push({
      label: "Files to add/update in database",
      value: formatGroupedInt(addedChanged),
      valueClassName: gapValueClass,
    });
  }
  if (!loading && movedCount > 0) {
    metricItems.push({
      label: "Moved files",
      value: formatGroupedInt(movedCount),
      valueClassName: "text-muted-foreground",
    });
  }
  if (!loading && filesComplete) {
    metricItems.push({
      label: "Files",
      value: formatGroupedInt(filesTotal),
      ...folderCountRow(treeNeed),
      valueClassName: "text-muted-foreground",
    });
  }
  if (!loading && qs != null && filesTotal > 0 && !filesComplete) {
    metricItems.push({
      label: "Files analyzed (quick scan)",
      value: formatGroupedInt(filesTotal),
      ...folderCountRow(treeNeed),
      valueClassName: "text-muted-foreground",
    });
  }
  if (!loading && filesFullyScanned && scanIsOutdated) {
    metricItems.push({
      label: `Full scan older than ${formatGroupedInt(outdatedAfterDays)} days`,
      labelClassName: "text-warning",
      value: formatOldestScanLabel(scanFreshness.oldestFolderScanCompletedAt, dateFormat),
      valueClassName: "text-warning",
    });
  }
  metricItems.push({ label: "Last file change", value: lastDataChange });

  const catchUpDisabled =
    loading ||
    qs == null ||
    (filesMissingFullScan === 0 && addedChanged === 0 && movedCount === 0);

  const playLocked = actionPending || lockInteraction;

  const actionSlot = onRunFolderScan ? (
    <FolderTreeScanPlayMenu
      ariaLabel={`Run ${title}`}
      disabled={playLocked}
      pending={actionPending}
      playToneClass={playToneClass}
      catchUpDisabled={catchUpDisabled}
      onChoose={onRunFolderScan}
    />
  ) : undefined;

  return (
    <SummaryActionCard
      icon={ListChecks}
      title={title}
      tone={scanTone}
      titleClassName="text-[1.65rem]"
      headerMode="settings"
      titleAction={<SummaryCardDetailToggle level={detail.visibleLevel} onChange={detail.setVisibleLevel} />}
      headerSlot={
        <SummaryCardSettingsMenu
          detailLevel={detail.savedLevel}
          onDetailLevelChange={detail.saveLevel}
          onInfoClick={onInfoClick}
        />
      }
      statusSlot={
        <SummaryCardStatusStack
          loading={loading}
          topRow={<SummaryCardStatusIndicator tone={scanTone} empty={qs == null} percentLabel={scanTone === "green" ? undefined : filePercent} />}
          bottomRow={statusCountLine}
        />
      }
      actionSlot={actionSlot}
    >
      {loading ? null : <SummaryMetricGrid items={metricItems} />}
    </SummaryActionCard>
  );
}
