import type { FaceClusteringProgressPhase, TaskStatus } from "@emk/media-store";
import type { ReactElement, ReactNode } from "react";
import { UI_TEXT } from "../../../lib/ui-text";
import { buildFaceClusteringStatsText } from "../../../lib/face-clustering-progress-stats";
import type { DesktopStore } from "../../../stores/desktop-store";
import { dockCardStatus } from "../../../lib/dock-card-status";
import { ProgressDockCloseButton } from "../ProgressDockCloseButton";
import { ProgressClauseText } from "../ProgressClauseText";
import { useProgressEta } from "./use-progress-eta";
import { ProgressCardBody } from "./ProgressCardBody";

interface FaceClusteringCardProps {
  store: DesktopStore;
  isFaceClusteringRunning: boolean;
  faceClusteringJobId: string | null;
  faceClusteringError: string | null;
  faceClusteringPhase: FaceClusteringProgressPhase | null;
  faceClusteringProcessed: number;
  faceClusteringTotal: number;
  faceClusteringProgressPercent: number;
  faceClusteringClusterCount: number | null;
  faceClusteringTotalFaces: number;
  faceClusteringStatus: TaskStatus;
  onCancelFaceClustering: () => void;
}

export function FaceClusteringCard({
  store,
  isFaceClusteringRunning,
  faceClusteringJobId,
  faceClusteringError,
  faceClusteringPhase,
  faceClusteringProcessed,
  faceClusteringTotal,
  faceClusteringProgressPercent,
  faceClusteringClusterCount,
  faceClusteringTotalFaces,
  faceClusteringStatus,
  onCancelFaceClustering,
}: FaceClusteringCardProps): ReactElement {
  const faceClusteringTimeLeftText = useProgressEta({
    running: isFaceClusteringRunning,
    jobId: faceClusteringJobId,
    processed: faceClusteringProcessed,
    total: faceClusteringTotal,
  });
  const progressPercent = faceClusteringProgressPercent;
  const statsLine = buildFaceClusteringStatsText({
    status: faceClusteringStatus,
    phase: faceClusteringPhase,
    processed: faceClusteringProcessed,
    total: faceClusteringTotal,
    totalFaces: faceClusteringTotalFaces,
    clusterCount: faceClusteringClusterCount,
  });
  const statsText: ReactNode =
    faceClusteringStatus === "cancelled" ? (
      <>
        <span className="font-medium text-warning">Cancelled</span>
        <span>{" · "}</span>
        <ProgressClauseText text={statsLine} />
      </>
    ) : (
      statsLine
    );
  const rightText = faceClusteringTimeLeftText
    ? `${UI_TEXT.analysisTimeLeftLabel}: ${faceClusteringTimeLeftText}`
    : null;

  return (
    <ProgressCardBody
      title={UI_TEXT.faceClusteringPanelTitle}
      action={
        <ProgressDockCloseButton
          title={isFaceClusteringRunning ? UI_TEXT.faceClusteringCancel : UI_TEXT.faceClusteringClose}
          ariaLabel={isFaceClusteringRunning ? UI_TEXT.faceClusteringCancel : UI_TEXT.faceClusteringClose}
          disabled={isFaceClusteringRunning && !faceClusteringJobId}
          onClick={() => {
            if (isFaceClusteringRunning) {
              onCancelFaceClustering();
            }
            store.getState().setFaceClusteringPanelVisible(false);
            store.getState().resetFaceClustering();
          }}
        />
      }
      progressPercent={progressPercent}
      ariaLabel="Face grouping progress"
      status={dockCardStatus({
        running: isFaceClusteringRunning,
        jobError: faceClusteringError,
        stoppedEarly: faceClusteringStatus === "cancelled",
      })}
      statsText={statsText}
      rightText={rightText}
      error={faceClusteringError}
      showProgress
    />
  );
}
