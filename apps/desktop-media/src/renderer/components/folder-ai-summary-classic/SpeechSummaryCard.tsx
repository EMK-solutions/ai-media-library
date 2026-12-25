import { AudioLines } from "lucide-react";
import type { ReactElement } from "react";
import type { FolderAiPipelineCounts } from "../../../shared/ipc";
import type { FolderAiPipelineQueueStatus } from "../../lib/folder-ai-pipeline-queue-status";
import { useSummaryCardDetailLevel } from "../../hooks/use-summary-card-detail-level";
import { useDesktopStore } from "../../stores/desktop-store";
import type { SummaryPipelineKind } from "../../types/folder-ai-summary-types";
import { UI_TEXT } from "../../lib/ui-text";
import {
  speechCoverageMetricItems,
  speechMissingSearchItem,
  speechTopLanguageItems,
} from "../folder-ai-summary/speech-coverage-items";
import { SpeechPlayMenu } from "./SpeechPlayMenu";
import { SummaryCardDetailToggle } from "./SummaryCardDetailToggle";
import { SummaryCardSettingsMenu } from "./SummaryCardSettingsMenu";
import { SummaryPipelineCard } from "./SummaryPipelineCard";
import { missingSearchLineTone, statusTone, toneText } from "./classic-status-tone";

export function SpeechSummaryCard({
  pipeline,
  loading = false,
  actionPending = false,
  queueStatus = null,
  onRunPipeline,
  onInfoClick,
}: {
  pipeline: FolderAiPipelineCounts;
  loading?: boolean;
  actionPending?: boolean;
  queueStatus?: FolderAiPipelineQueueStatus;
  onRunPipeline?: (pipeline: SummaryPipelineKind) => void;
  onInfoClick?: () => void;
}): ReactElement | null {
  const enabled = useDesktopStore((state) => state.speechAnalysisSettings.enabled);
  const indexForSearch = useDesktopStore((state) => state.speechAnalysisSettings.indexForSearch);
  const updateSpeechSetting = useDesktopStore((state) => state.updateSpeechAnalysisSetting);
  const detail = useSummaryCardDetailLevel("speech");
  if (!enabled) return null;
  const missingSearch = pipeline.speechMissingSearchCount ?? 0;
  const missingSearchItem = speechMissingSearchItem(pipeline, toneText(missingSearchLineTone(pipeline)));
  const topLanguages = detail.visibleLevel === "details" ? speechTopLanguageItems(pipeline) : [];
  const tone = loading ? "neutral" : statusTone(pipeline);
  const busy = actionPending || queueStatus !== null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-semibold text-muted-foreground">Videos</h3>
      <div className="flex flex-wrap gap-3">
        <SummaryPipelineCard
          icon={AudioLines}
          title="Video speech to text"
          pipeline={pipeline}
          actionPipeline={missingSearch > 0 ? undefined : "speech"}
          loading={loading}
          actionPending={actionPending}
          queueStatus={queueStatus}
          onRunPipeline={onRunPipeline}
          completedLabel="Transcribed"
          itemsBeforeFailed={missingSearchItem ? [missingSearchItem] : undefined}
          extraItems={speechCoverageMetricItems(pipeline, detail.visibleLevel)}
          detailColumn={
            topLanguages.length > 0
              ? { title: UI_TEXT.folderAiSummarySpeechTopLanguages, items: topLanguages }
              : undefined
          }
          primaryColumnTitle={
            topLanguages.length > 0 ? UI_TEXT.folderAiSummarySpeechAnalysisSummary : undefined
          }
          titleAction={<SummaryCardDetailToggle level={detail.visibleLevel} onChange={detail.setVisibleLevel} />}
          headerMode="settings"
          headerSlot={
            <SummaryCardSettingsMenu
              detailLevel={detail.savedLevel}
              onDetailLevelChange={detail.saveLevel}
              onInfoClick={onInfoClick}
              toggle={{
                label: UI_TEXT.folderAiSummarySpeechIndexToggle,
                checked: indexForSearch,
                onChange: (next) => updateSpeechSetting("indexForSearch", next),
              }}
            />
          }
          playSlot={
            missingSearch > 0 ? (
              <SpeechPlayMenu
                tone={tone}
                disabled={busy}
                pending={actionPending || queueStatus === "running"}
                queued={queueStatus === "queued"}
                onSpeechToText={() => onRunPipeline?.("speech")}
                onAddToSearch={() => onRunPipeline?.("speech-index")}
              />
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
