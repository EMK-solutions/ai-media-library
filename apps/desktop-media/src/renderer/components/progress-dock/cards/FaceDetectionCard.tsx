import type { FaceServiceStatus } from "@emk/media-store";
import type { ReactElement } from "react";
import type { FaceEtaState } from "../../../hooks/use-eta-tracking";
import { UI_TEXT } from "../../../lib/ui-text";
import { failedClause, formatCount, joinProgressClauses } from "../../../lib/progress-stats-format";
import { buildFaceDetectionStatsText } from "../../../lib/pipeline-queue-progress-stats";
import type { DesktopStore } from "../../../stores/desktop-store";
import { dockCardStatus } from "../../../lib/dock-card-status";
import { ProgressDockCloseButton } from "../ProgressDockCloseButton";
import { ProgressCardBody } from "./ProgressCardBody";

interface FaceDetectionCardProps {
  store: DesktopStore;
  faceEta: FaceEtaState;
  isDetectingFaces: boolean;
  faceJobId: string | null;
  faceError: string | null;
  faceCurrentFolderPath: string | null;
  faceServiceStatus: FaceServiceStatus | null;
  onCancelFaceDetection: () => void;
}

export function FaceDetectionCard({
  store,
  faceEta,
  isDetectingFaces,
  faceJobId,
  faceError,
  faceCurrentFolderPath,
  faceServiceStatus,
  onCancelFaceDetection,
}: FaceDetectionCardProps): ReactElement {
  const shouldShowProgress = isDetectingFaces || faceEta.faceTotal > 0;
  const progressPercent = faceEta.faceProgressPercent;
  const imagesWithFaces = faceEta.faceItems.filter(
    (item) => item.status === "success" && (item.faceCount ?? 0) > 0,
  ).length;
  const statsCore = buildFaceDetectionStatsText(
    {
      imageProcessed: faceEta.faceProcessed,
      imageTotal: faceEta.faceTotal,
      imagesWithFaces,
    },
    faceEta.faceProcessed,
    faceEta.faceTotal,
  );
  const { failed, cancelled } = faceEta.faceCounts;
  const statsText = joinProgressClauses([
    statsCore,
    failedClause(failed),
    cancelled > 0 ? `Cancelled: ${formatCount(cancelled)}` : "",
  ]);
  const rightText = faceEta.faceTimeLeftText
    ? `${UI_TEXT.analysisTimeLeftLabel}: ${faceEta.faceTimeLeftText}`
    : null;
  const errorText =
    faceServiceStatus && !faceServiceStatus.healthy
      ? `${UI_TEXT.faceDetectionServiceUnavailable}${faceServiceStatus.error ? ` Error: ${faceServiceStatus.error}` : ""}`
      : faceError;

  return (
    <ProgressCardBody
      title={`${UI_TEXT.faceDetectionPanelTitle}${
        isDetectingFaces && faceCurrentFolderPath ? ` - ${faceCurrentFolderPath.split(/[\\/]/).pop()}` : ""
      }`}
      action={
        <ProgressDockCloseButton
          title={isDetectingFaces ? UI_TEXT.cancelFaceDetection : "Close face detection status"}
          ariaLabel={isDetectingFaces ? UI_TEXT.cancelFaceDetection : "Close face detection status"}
          disabled={isDetectingFaces && !faceJobId}
          onClick={() => {
            if (isDetectingFaces) {
              onCancelFaceDetection();
            }
            store.getState().setFacePanelVisible(false);
          }}
        />
      }
      progressPercent={progressPercent}
      ariaLabel="Face detection progress"
      status={dockCardStatus({
        running: isDetectingFaces,
        // A stopped face service says nothing about a run that has ended.
        jobError: faceError,
        files: { failed, total: faceEta.faceTotal },
        stoppedEarly: cancelled > 0 || faceEta.faceProcessed < faceEta.faceTotal,
      })}
      statsText={statsText}
      rightText={rightText}
      error={errorText}
      showProgress={shouldShowProgress}
    />
  );
}
