import { Loader2 } from "lucide-react";
import type { ReactElement } from "react";
import { formatCount, formatCountRatio, progressClauseSeparator } from "../../../lib/progress-stats-format";
import type { DesktopStore } from "../../../stores/desktop-store";
import { dockCardStatus } from "../../../lib/dock-card-status";
import { ProgressDockCloseButton } from "../ProgressDockCloseButton";
import { ProgressCardBody } from "./ProgressCardBody";

interface ImageRotationCardProps {
  store: DesktopStore;
  isImageRotationRunning: boolean;
  imageRotationJobId: string | null;
  imageRotationProcessed: number;
  imageRotationTotal: number;
  imageRotationWronglyRotated: number;
  imageRotationFailed: number;
  imageRotationFolderPath: string | null;
  imageRotationError: string | null;
  onCancelImageRotation: () => void;
}

export function ImageRotationCard({
  store,
  isImageRotationRunning,
  imageRotationJobId,
  imageRotationProcessed,
  imageRotationTotal,
  imageRotationWronglyRotated,
  imageRotationFailed,
  imageRotationFolderPath,
  imageRotationError,
  onCancelImageRotation,
}: ImageRotationCardProps): ReactElement {
  const progressPercent =
    imageRotationTotal > 0 ? Math.min(100, Math.round((imageRotationProcessed / imageRotationTotal) * 100)) : 0;
  const folderLabel = isImageRotationRunning && imageRotationFolderPath
    ? ` - ${imageRotationFolderPath.split(/[\\/]/).pop()}`
    : "";
  const statsText = `Processed: ${formatCountRatio(
    imageRotationProcessed,
    imageRotationTotal,
  )}${progressClauseSeparator}Wrongly rotated: ${formatCount(imageRotationWronglyRotated)}${
    imageRotationFailed > 0 ? `${progressClauseSeparator}Failed: ${formatCount(imageRotationFailed)}` : ""
  }`;

  return (
    <ProgressCardBody
      title={
        <>
          {isImageRotationRunning ? (
            <Loader2 size={14} className="animate-spin text-muted-foreground" aria-hidden="true" />
          ) : null}
          <span>{`Wrongly rotated images${folderLabel}`}</span>
        </>
      }
      action={
        <ProgressDockCloseButton
          title={isImageRotationRunning ? "Cancel image rotation detection" : "Close image rotation status"}
          ariaLabel={isImageRotationRunning ? "Cancel image rotation detection" : "Close image rotation status"}
          disabled={isImageRotationRunning && !imageRotationJobId}
          onClick={() => {
            if (isImageRotationRunning) {
              onCancelImageRotation();
            }
            store.getState().setImageRotationPanelVisible(false);
          }}
        />
      }
      progressPercent={progressPercent}
      ariaLabel="Image rotation progress"
      status={dockCardStatus({
        running: isImageRotationRunning,
        error: imageRotationError,
        stoppedEarly: imageRotationProcessed < imageRotationTotal,
      })}
      statsText={statsText}
      error={imageRotationError}
      showProgress={isImageRotationRunning || imageRotationTotal > 0}
    />
  );
}
