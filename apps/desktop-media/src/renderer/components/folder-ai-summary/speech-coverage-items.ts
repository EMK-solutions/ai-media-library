import type { FolderAiPipelineCounts } from "../../../shared/ipc";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import type { SummaryMetricGridItem } from "./SummaryMetricGrid";

/** Shows how many successful transcriptions had no speech, including zero. */
export function speechWithoutVoiceItems(pipeline: FolderAiPipelineCounts): SummaryMetricGridItem[] {
  if (pipeline.doneCount <= 0) return [];
  return [
    {
      label: UI_TEXT.folderAiSummarySpeechWithoutVoice,
      value: formatGroupedInt(pipeline.videosWithoutVoiceCount ?? 0),
    },
  ];
}
