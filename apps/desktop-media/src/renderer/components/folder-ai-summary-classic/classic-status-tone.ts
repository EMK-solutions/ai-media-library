import type { FolderAiPipelineCounts, SummaryCardToneMode } from "../../../shared/ipc";
import { pipelineIsComplete } from "../../lib/folder-ai-summary-formatters";
import type { SummaryStatusTone } from "./summary-card-types";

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

/**
 * Same rule as pipeline cards: red when none of the work is done, amber when some remains.
 * Here the work is transcribed videos that have voice. Red means every one of them is missing
 * from search. Any video already in search turns the line amber.
 */
export function missingSearchLineTone(pipeline: FolderAiPipelineCounts): Extract<SummaryStatusTone, "amber" | "red"> {
  const missing = pipeline.speechMissingSearchCount ?? 0;
  const voiced = Math.max(0, pipeline.doneCount - (pipeline.videosWithoutVoiceCount ?? 0));
  return voiced <= 0 || missing >= voiced ? "red" : "amber";
}
