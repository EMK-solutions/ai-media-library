import { Users } from "lucide-react";
import type { ReactElement } from "react";
import type { FolderAiCoverageReport, FolderAiPipelineCounts, FolderFaceKindCoverage } from "../../../shared/ipc";
import { EMPTY_FACE_PIPELINE, resolveFaceKinds } from "../../lib/face-kind-coverage";
import type { FaceDetectionMediaScope } from "../../lib/face-detection-run-scope";
import type { FolderAiPipelineQueueStatus } from "../../lib/folder-ai-pipeline-queue-status";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import { useSummaryCardDetailLevel } from "../../hooks/use-summary-card-detail-level";
import { useDesktopStore, useDesktopStoreApi } from "../../stores/desktop-store";
import { FaceDetectionKindLines, FaceImageStatusMark } from "./FaceDetectionKindLines";
import { FaceDetectionPlayMenu } from "./FaceDetectionPlayMenu";
import { SplitStatusSummaryCard } from "./SplitStatusSummaryCard";
import { SummaryStatusGlyph } from "./SummaryStatusGlyph";
import type { SummaryCardToneMode } from "../folder-ai-summary/summary-card-formatters";
import { combineSummaryTones, statusTone } from "./classic-status-tone";

function analyzedCaption(pipeline: FolderAiPipelineCounts): string | undefined {
  if (statusTone(pipeline) === "amber" && pipeline.totalImages > 0 && pipeline.doneCount > 0) {
    return formatGroupedInt(pipeline.doneCount);
  }
  return undefined;
}

function useFaceCardTone(kinds: FolderFaceKindCoverage): {
  mode: SummaryCardToneMode;
  setMode: (mode: SummaryCardToneMode) => void;
  tone: ReturnType<typeof combineSummaryTones>;
} {
  const mode = useDesktopStore((state) => state.folderScanningSettings.faceSummaryCardToneMode);
  const store = useDesktopStoreApi();
  const setMode = (next: SummaryCardToneMode): void => {
    store.getState().updateFolderScanningSetting("faceSummaryCardToneMode", next);
  };
  const videos = kinds.videosInScope ? kinds.videos : EMPTY_FACE_PIPELINE;
  return {
    mode,
    setMode,
    tone: combineSummaryTones(statusTone(kinds.images), statusTone(videos), mode),
  };
}

export function FaceDetectionSummaryCard({
  coverage,
  videoFileCount,
  loading = false,
  actionPending = false,
  queueStatus = null,
  onRunFaceScope,
  onInfoClick,
}: {
  coverage: FolderAiCoverageReport;
  videoFileCount: number;
  loading?: boolean;
  actionPending?: boolean;
  queueStatus?: FolderAiPipelineQueueStatus;
  onRunFaceScope?: (scope: FaceDetectionMediaScope) => void;
  onInfoClick?: () => void;
}): ReactElement {
  const kinds = resolveFaceKinds(coverage);
  const card = useFaceCardTone(kinds);
  const detail = useSummaryCardDetailLevel("face");
  const tone = loading ? "neutral" : card.tone;
  return (
    <SplitStatusSummaryCard
      icon={Users}
      title={UI_TEXT.folderAiSummaryFaceCardTitle}
      tone={tone}
      loading={loading}
      primaryMark={loading ? undefined : <FaceImageStatusMark pipeline={kinds.images} />}
      primaryStatus={<SummaryStatusGlyph pipeline={kinds.images} />}
      primaryCaption={loading ? undefined : analyzedCaption(kinds.images)}
      toneMode={card.mode}
      onToneModeChange={card.setMode}
      detailLevel={detail.visibleLevel}
      onDetailLevelChange={detail.setVisibleLevel}
      savedDetailLevel={detail.savedLevel}
      onSaveDetailLevel={detail.saveLevel}
      onInfoClick={onInfoClick}
      actionSlot={
        onRunFaceScope ? (
          <FaceDetectionPlayMenu
            tone={tone}
            disabled={actionPending || queueStatus !== null}
            pending={actionPending || queueStatus === "running"}
            queued={queueStatus === "queued"}
            onChoose={onRunFaceScope}
          />
        ) : undefined
      }
    >
      <FaceDetectionKindLines
        coverage={coverage}
        videoFileCount={videoFileCount}
        detailLevel={detail.visibleLevel}
      />
    </SplitStatusSummaryCard>
  );
}
