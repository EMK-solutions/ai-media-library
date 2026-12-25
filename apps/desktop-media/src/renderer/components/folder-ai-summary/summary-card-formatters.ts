import { formatDateByPreference } from "@emk/shared-contracts";
import type {
  DateDisplayFormat,
  FolderAiPipelineCounts,
  FolderAiSummaryOverview,
  FolderGeoMediaCoverage,
  SummaryCardToneMode,
} from "../../../shared/ipc";
import type { WorkStatus } from "../../lib/work-status";

export const pendingPipeline: FolderAiPipelineCounts = {
  doneCount: 0,
  failedCount: 0,
  totalImages: 0,
  label: "empty",
};

export const pendingGeoCoverage: FolderGeoMediaCoverage = {
  total: 0,
  withGpsCount: 0,
  withoutGpsCount: 0,
  locationDetailsDoneCount: 0,
};

export const pendingOverview: FolderAiSummaryOverview = {
  folderPath: "",
  recursive: true,
  totalImages: 0,
  totalVideos: 0,
  scanFreshness: {
    lastMetadataScanCompletedAt: null,
    oldestFolderScanCompletedAt: null,
    oldestMetadataExtractedAt: null,
    lastMetadataExtractedAt: null,
    scannedCount: 0,
    unscannedCount: 0,
    totalMedia: 0,
    folderTreeQuickScan: null,
  },
};

export function mediaLocationPipeline(coverage: FolderGeoMediaCoverage): FolderAiPipelineCounts {
  const label =
    coverage.withGpsCount === 0
      ? "empty"
      : coverage.locationDetailsDoneCount === 0
        ? "not_done"
        : coverage.locationDetailsDoneCount === coverage.withGpsCount
          ? "done"
          : "partial";
  return { doneCount: coverage.locationDetailsDoneCount, failedCount: 0, totalImages: coverage.withGpsCount, label };
}

/** `attention` means the scanned files need another look: some changed on disk, or the scan is too old. */
export function folderScanWorkStatus(input: {
  loading: boolean;
  hasQuickScan: boolean;
  filesCovered: number;
  filesMissingFullScan: number;
  addedChanged: number;
  scanIsOutdated: boolean;
}): WorkStatus {
  if (input.loading || !input.hasQuickScan) return "empty";
  if (input.filesMissingFullScan <= 0 && input.addedChanged <= 0) return input.scanIsOutdated ? "attention" : "done";
  if (input.filesCovered <= 0) return "notStarted";
  return input.addedChanged > 0 ? "attention" : "inProgress";
}

export type { SummaryCardToneMode };

const WORST_FIRST: readonly WorkStatus[] = ["failed", "notStarted", "inProgress", "attention", "done"];
const FINISHED: readonly WorkStatus[] = ["failed", "attention", "done"];

/**
 * Status of a card with two columns. An empty column is ignored.
 * primary: the left column. worst: the column that needs the user most.
 * balanced: both columns as one job. It failed only when every file in both columns failed,
 * and it is in progress until both are finished.
 */
export function combineWorkStatuses(left: WorkStatus, right: WorkStatus, mode: SummaryCardToneMode): WorkStatus {
  if (left === "empty") return right;
  if (right === "empty" || left === right || mode === "primary") return left;
  if (mode === "worst") return WORST_FIRST.find((status) => status === left || status === right) ?? left;
  if (!FINISHED.includes(left) || !FINISHED.includes(right)) return "inProgress";
  return left === "attention" || right === "attention" ? "attention" : "done";
}

export function formatOldestScanLabel(
  oldestMetadataExtractedAt: string | null,
  dateFormat: DateDisplayFormat,
): string {
  if (!oldestMetadataExtractedAt) return "—";
  const formatted = formatDateByPreference(oldestMetadataExtractedAt, dateFormat);
  return formatted || oldestMetadataExtractedAt;
}
