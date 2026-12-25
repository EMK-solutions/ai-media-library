import { Users } from "lucide-react";
import type { ReactElement } from "react";
import type { FolderAiCoverageReport, FolderFaceKindCoverage } from "../../../shared/ipc";
import { EMPTY_FACE_PIPELINE, resolveFaceKinds } from "../../lib/face-kind-coverage";
import type { FaceDetectionMediaScope } from "../../lib/face-detection-run-scope";
import type { FolderAiPipelineQueueStatus } from "../../lib/folder-ai-pipeline-queue-status";
import { UI_TEXT } from "../../lib/ui-text";
import { pipelineWorkStatus, workStatusLabel, type WorkStatus } from "../../lib/work-status";
import { useSummaryCardDetailLevel } from "../../hooks/use-summary-card-detail-level";
import { useDesktopStore, useDesktopStoreApi } from "../../stores/desktop-store";
import { FaceDetectionKindLines } from "./FaceDetectionKindLines";
import { FaceDetectionPlayMenu } from "./FaceDetectionPlayMenu";
import { SplitStatusSummaryCard } from "./SplitStatusSummaryCard";
import { combineWorkStatuses, type SummaryCardToneMode } from "./summary-card-formatters";

function useFaceCardStatus(kinds: FolderFaceKindCoverage): {
  mode: SummaryCardToneMode;
  setMode: (mode: SummaryCardToneMode) => void;
  status: WorkStatus;
  failedCount: number;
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
    status: combineWorkStatuses(pipelineWorkStatus(kinds.images), pipelineWorkStatus(videos), mode),
    failedCount: kinds.images.failedCount + videos.failedCount,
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
  const card = useFaceCardStatus(kinds);
  const detail = useSummaryCardDetailLevel("face");
  return (
    <SplitStatusSummaryCard
      icon={Users}
      title={UI_TEXT.folderAiSummaryFaceCardTitle}
      status={card.status}
      statusLabel={workStatusLabel(card.status)}
      failedCount={card.failedCount}
      loading={loading}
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
