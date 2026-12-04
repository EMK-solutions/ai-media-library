import { Users } from "lucide-react";
import type { ReactElement } from "react";
import type { FolderAiCoverageReport, FolderAiPipelineCounts, FolderFaceKindCoverage, SummaryCardDetailLevel } from "../../../shared/ipc";
import { EMPTY_FACE_PIPELINE, resolveFaceKinds } from "../../lib/face-kind-coverage";
import type { FaceDetectionMediaScope } from "../../lib/face-detection-run-scope";
import type { FolderAiPipelineQueueStatus } from "../../lib/folder-ai-pipeline-queue-status";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import { useDesktopStore, useDesktopStoreApi } from "../../stores/desktop-store";
import { FaceDetectionKindLines, FaceImageStatusMark } from "./FaceDetectionKindLines";
import { FaceDetectionPlayMenu } from "./FaceDetectionPlayMenu";
import { SplitStatusSummaryCard } from "./SplitStatusSummaryCard";
import { SummaryStatusGlyph } from "./SummaryStatusGlyph";
import { combineSummaryTones, statusTone, type SummaryCardToneMode } from "./summary-card-formatters";

function analyzedCaption(pipeline: FolderAiPipelineCounts): string | undefined {
  if (statusTone(pipeline) === "amber" && pipeline.totalImages > 0 && pipeline.doneCount > 0) {
    return formatGroupedInt(pipeline.doneCount);
  }
  return undefined;
}

function useFaceCardDetailLevel(): {
  level: SummaryCardDetailLevel;
  setLevel: (level: SummaryCardDetailLevel) => void;
} {
  const level = useDesktopStore(
    (state) => state.folderScanningSettings.summaryCardDetailLevelByCard.face ?? "details",
  );
  const store = useDesktopStoreApi();
  const setLevel = (next: SummaryCardDetailLevel): void => {
    const current = store.getState().folderScanningSettings.summaryCardDetailLevelByCard;
    store.getState().updateFolderScanningSetting("summaryCardDetailLevelByCard", { ...current, face: next });
  };
  return { level, setLevel };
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
  const detail = useFaceCardDetailLevel();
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
      detailLevel={detail.level}
      onDetailLevelChange={detail.setLevel}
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
        detailLevel={detail.level}
      />
    </SplitStatusSummaryCard>
  );
}
