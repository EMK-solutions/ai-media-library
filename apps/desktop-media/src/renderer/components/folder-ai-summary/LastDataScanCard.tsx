import { CornerDownRight, ListChecks } from "lucide-react";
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
import { workStatusLabel } from "../../lib/work-status";
import { FolderTreeScanPlayMenu } from "./FolderTreeScanPlayMenu";
import { SummaryActionCard } from "./SummaryActionCard";
import { SummaryCardDetailToggle } from "./SummaryCardDetailToggle";
import { SummaryCardSettingsMenu } from "./SummaryCardSettingsMenu";
import { SummaryMetricGrid, type SummaryMetricGridItem } from "./SummaryMetricGrid";
import { folderScanWorkStatus, formatOldestScanLabel } from "./summary-card-formatters";

function FolderCountLabel(): ReactElement {
  return (
    <span className="inline-flex items-center gap-1 pl-4">
      <CornerDownRight size={14} aria-hidden="true" />
      <span>Folders</span>
    </span>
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

  const status = folderScanWorkStatus({
    loading,
    hasQuickScan: qs != null,
    filesCovered,
    filesMissingFullScan,
    addedChanged,
    scanIsOutdated,
  });

  const filePercent = formatFolderTreeScanCoveragePercentDisplay(filesCovered, filesTotal, addedChanged);

  const metricItems: SummaryMetricGridItem[] = [];
  if (!loading && filesMissingFullScan > 0) {
    metricItems.push({
      label: "Files missing full scan",
      value: formatGroupedInt(filesMissingFullScan),
      ...folderCountRow(foldersMissingFullScan),
      valueClassName: "text-foreground",
    });
  }
  if (!loading && addedChanged > 0) {
    metricItems.push({
      label: "Files to add/update in database",
      value: formatGroupedInt(addedChanged),
      valueClassName: "text-foreground",
    });
  }
  if (!loading && movedCount > 0) {
    metricItems.push({
      label: "Moved files",
      value: formatGroupedInt(movedCount),
    });
  }
  if (!loading && filesComplete) {
    metricItems.push({
      label: "Files",
      value: formatGroupedInt(filesTotal),
      ...folderCountRow(treeNeed),
    });
  }
  if (!loading && qs != null && filesTotal > 0 && !filesComplete) {
    metricItems.push({ label: "Files fully scanned", value: `${filePercent} (${formatGroupedInt(filesCovered)})` });
    metricItems.push({
      label: "Files analyzed (quick scan)",
      value: formatGroupedInt(filesTotal),
      ...folderCountRow(treeNeed),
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
      catchUpDisabled={catchUpDisabled}
      onChoose={onRunFolderScan}
    />
  ) : undefined;

  return (
    <SummaryActionCard
      icon={ListChecks}
      title={title}
      status={status}
      statusLabel={workStatusLabel(status, { percent: filePercent })}
      loading={loading}
      progressPercent={filesTotal > 0 ? (filesCovered / filesTotal) * 100 : undefined}
      headerMode="settings"
      titleAction={<SummaryCardDetailToggle level={detail.visibleLevel} onChange={detail.setVisibleLevel} />}
      headerSlot={
        <SummaryCardSettingsMenu
          detailLevel={detail.savedLevel}
          onDetailLevelChange={detail.saveLevel}
          onInfoClick={onInfoClick}
        />
      }
      actionSlot={actionSlot}
    >
      {loading ? null : <SummaryMetricGrid items={metricItems} />}
    </SummaryActionCard>
  );
}
