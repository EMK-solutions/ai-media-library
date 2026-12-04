import { formatDateByPreference } from "@emk/shared-contracts";
import type {
  DateDisplayFormat,
  FolderAiPipelineCounts,
  FolderAiSummaryOverview,
  FolderGeoMediaCoverage,
  SummaryCardToneMode,
} from "../../../shared/ipc";
import { pipelineIsComplete } from "../../lib/folder-ai-summary-formatters";
import type { SummaryStatusTone } from "./summary-card-types";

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

/**
 * Folder scan card color. Red means nothing has been fully scanned yet.
 * Partial progress, including a high percent with a few files left, is amber.
 * A finished scan is green, or amber when that scan is older than the outdated setting.
 */
export function folderScanCardTone(input: {
  loading: boolean;
  hasQuickScan: boolean;
  filesCovered: number;
  filesMissingFullScan: number;
  addedChanged: number;
  scanIsOutdated: boolean;
}): SummaryStatusTone {
  if (input.loading || !input.hasQuickScan) return "neutral";
  const workRemaining = input.filesMissingFullScan > 0 || input.addedChanged > 0;
  if (!workRemaining) return input.scanIsOutdated ? "amber" : "green";
  if (input.filesCovered <= 0) return "red";
  return "amber";
}

export function statusTone(pipeline: FolderAiPipelineCounts): SummaryStatusTone {
  const complete = pipelineIsComplete(pipeline);
  if ((pipeline.label === "done" || (pipeline.label === "partial" && complete)) && pipeline.totalImages > 0) {
    return "green";
  }
  if (pipeline.label === "partial" && pipeline.totalImages > 0) return "amber";
  if (pipeline.label === "not_done" && pipeline.totalImages > 0) return "red";
  return "neutral";
}

export function toneText(tone: SummaryStatusTone): string {
  if (tone === "green") return "text-success";
  if (tone === "amber") return "text-warning";
  if (tone === "red") return "text-destructive";
  return "text-muted-foreground";
}

export function toneBorder(tone: SummaryStatusTone): string {
  if (tone === "green") return "border-success/70";
  if (tone === "amber") return "border-warning/70";
  if (tone === "red") return "border-destructive/70";
  return "border-border";
}

export type { SummaryCardToneMode };

/**
 * Combine two column tones.
 * An empty column (neutral) is ignored. One real column uses that column.
 * primary: the left column. worst: red, then amber, then green.
 * balanced: green only when every real column is green, red only when every real column is red.
 */
export function combineSummaryTones(
  left: SummaryStatusTone,
  right: SummaryStatusTone,
  mode: SummaryCardToneMode,
): SummaryStatusTone {
  const present = [left, right].filter((tone) => tone !== "neutral");
  if (present.length === 0) return "neutral";
  if (present.length === 1) return present[0]!;
  if (mode === "primary") return left;
  if (mode === "worst") {
    if (present.includes("red")) return "red";
    if (present.includes("amber")) return "amber";
    return "green";
  }
  if (present.every((tone) => tone === "green")) return "green";
  if (present.every((tone) => tone === "red")) return "red";
  return "amber";
}

export function combinedGeoTone(
  image: FolderAiPipelineCounts,
  video: FolderAiPipelineCounts,
): SummaryStatusTone {
  const tones = [statusTone(image), statusTone(video)];
  if (tones.includes("red")) return "red";
  if (tones.includes("amber")) return "amber";
  if (tones.every((tone) => tone === "green" || tone === "neutral") && tones.includes("green")) return "green";
  return "neutral";
}

export function formatOldestScanLabel(
  oldestMetadataExtractedAt: string | null,
  dateFormat: DateDisplayFormat,
): string {
  if (!oldestMetadataExtractedAt) return "—";
  const formatted = formatDateByPreference(oldestMetadataExtractedAt, dateFormat);
  return formatted || oldestMetadataExtractedAt;
}
