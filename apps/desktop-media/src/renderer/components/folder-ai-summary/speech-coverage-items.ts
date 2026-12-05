import type { FolderAiPipelineCounts, SummaryCardDetailLevel } from "../../../shared/ipc";
import { formatCoveragePercent, formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { selectSpeechTopLanguages, speechLanguageLabel } from "../../lib/speech-language-label";
import { UI_TEXT } from "../../lib/ui-text";
import type { SummaryMetricGridItem } from "./SummaryMetricGrid";
import { toneText } from "./summary-card-formatters";
import type { SummaryStatusTone } from "./summary-card-types";

/** Languages listed in the speech card's details column, after the noise cut. */
export const SPEECH_TOP_LANGUAGE_LIMIT = 5;

/**
 * Same rule as pipeline cards: red when none of the work is done, amber when some remains.
 * Here the work is transcribed videos that have voice. Red means every one of them is missing
 * from search. Any video already in search turns the line amber.
 */
export function missingSearchLineTone(missing: number, voiced: number): Extract<SummaryStatusTone, "amber" | "red"> {
  if (voiced <= 0 || missing >= voiced) return "red";
  return "amber";
}

/** Placed above Failed. Hidden when every spoken video is already in search. */
export function speechMissingSearchItem(pipeline: FolderAiPipelineCounts): SummaryMetricGridItem | null {
  const missingSearch = pipeline.speechMissingSearchCount ?? 0;
  if (missingSearch <= 0) return null;
  const withoutVoice = pipeline.videosWithoutVoiceCount ?? 0;
  const withVoice = Math.max(0, pipeline.doneCount - withoutVoice);
  const toneClass = toneText(missingSearchLineTone(missingSearch, withVoice));
  return {
    label: UI_TEXT.folderAiSummarySpeechMissingSearch,
    value: formatGroupedInt(missingSearch),
    labelClassName: toneClass,
    valueClassName: toneClass,
  };
}

/**
 * Speech-card lines after Failed.
 * Summary hides Without voice. Details shows it.
 * Top languages is a separate details column.
 */
export function speechCoverageMetricItems(
  pipeline: FolderAiPipelineCounts,
  detailLevel: SummaryCardDetailLevel = "summary",
): SummaryMetricGridItem[] {
  if (pipeline.doneCount <= 0) return [];
  const withoutVoice = pipeline.videosWithoutVoiceCount ?? 0;
  const withVoice = Math.max(0, pipeline.doneCount - withoutVoice);
  const items: SummaryMetricGridItem[] = [
    { label: UI_TEXT.folderAiSummarySpeechWithVoice, value: formatGroupedInt(withVoice) },
  ];
  if (detailLevel === "details") {
    items.push({
      label: UI_TEXT.folderAiSummarySpeechWithoutVoice,
      value: formatGroupedInt(withoutVoice),
    });
  }
  items.push({
    label: UI_TEXT.folderAiSummarySpeechLanguages,
    value: formatGroupedInt(pipeline.languageCount ?? 0),
  });
  return items;
}

/**
 * One line per language. The share is that language's videos divided by videos with voice
 * whose language is not empty. Silent files are already left out of `topLanguages`.
 */
export function speechTopLanguageItems(pipeline: FolderAiPipelineCounts): SummaryMetricGridItem[] {
  const languages = pipeline.topLanguages ?? [];
  const labeled = languages.reduce((sum, item) => sum + item.count, 0);
  if (labeled <= 0) return [];
  return selectSpeechTopLanguages(languages, SPEECH_TOP_LANGUAGE_LIMIT).map((item) => ({
    label: speechLanguageLabel(item.code),
    value: `${formatGroupedInt(item.count)} (${formatCoveragePercent(item.count, labeled)})`,
  }));
}

/** Search-index status for the speech tab: indexed voiced videos over videos with voice. */
export function speechSearchIndexPipeline(pipeline: FolderAiPipelineCounts): FolderAiPipelineCounts {
  const withoutVoice = pipeline.videosWithoutVoiceCount ?? 0;
  const withVoice = Math.max(0, pipeline.doneCount - withoutVoice);
  const missing = Math.min(pipeline.speechMissingSearchCount ?? 0, withVoice);
  const indexed = Math.max(0, withVoice - missing);
  if (withVoice <= 0) {
    return { doneCount: 0, failedCount: 0, totalImages: 0, label: "empty" };
  }
  const label = indexed >= withVoice ? "done" : indexed <= 0 ? "not_done" : "partial";
  return { doneCount: indexed, failedCount: 0, totalImages: withVoice, label };
}
