import type { FolderAiPipelineCounts } from "../../../shared/ipc";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { formatTopSpeechLanguages } from "../../lib/speech-language-label";
import { UI_TEXT } from "../../lib/ui-text";
import type { SummaryMetricGridItem } from "./SummaryMetricGrid";

/** Extra speech-card lines once at least one video was transcribed. */
export function speechCoverageMetricItems(pipeline: FolderAiPipelineCounts): SummaryMetricGridItem[] {
  if (pipeline.doneCount <= 0) return [];
  const items: SummaryMetricGridItem[] = [
    {
      label: UI_TEXT.folderAiSummarySpeechWithoutVoice,
      value: formatGroupedInt(pipeline.videosWithoutVoiceCount ?? 0),
    },
    {
      label: UI_TEXT.folderAiSummarySpeechLanguages,
      value: formatGroupedInt(pipeline.languageCount ?? 0),
    },
  ];
  const topLanguages = formatTopSpeechLanguages(pipeline.topLanguages ?? []);
  if (topLanguages) {
    items.push({
      label: UI_TEXT.folderAiSummarySpeechTopLanguages,
      value: topLanguages,
    });
  }
  return items;
}
