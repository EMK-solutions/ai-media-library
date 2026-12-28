import { Loader2 } from "lucide-react";
import type { ReactElement } from "react";
import type { MetadataProgressState } from "../../../hooks/use-eta-tracking";
import { UI_TEXT } from "../../../lib/ui-text";
import { failedClause, formatCount, formatCountRatio, progressClauseSeparator } from "../../../lib/progress-stats-format";
import type { DesktopStore } from "../../../stores/desktop-store";
import type { MetadataScanPhase } from "../../../../shared/ipc";
import { dockCardStatus } from "../../../lib/dock-card-status";
import { buttonClass } from "../../ui/button-class";
import { ProgressDockCloseButton } from "../ProgressDockCloseButton";
import { useProgressEta } from "./use-progress-eta";
import { ProgressCardBody } from "./ProgressCardBody";

interface MetadataScanCardProps {
  store: DesktopStore;
  metadataProgress: MetadataProgressState;
  metadataPhase: MetadataScanPhase | null;
  metadataPhaseProcessed: number;
  metadataPhaseTotal: number;
  isMetadataScanning: boolean;
  metadataJobId: string | null;
  onOpenRatingReview: () => void;
  onCancelMetadataScan: () => void;
}

export function MetadataScanCard({
  store,
  metadataProgress,
  metadataPhase,
  metadataPhaseProcessed,
  metadataPhaseTotal,
  isMetadataScanning,
  metadataJobId,
  onOpenRatingReview,
  onCancelMetadataScan,
}: MetadataScanCardProps): ReactElement {
  const { ratingConflicts } = metadataProgress;
  const metadataSteps = metadataProgress.metadataUserPhaseCount;
  const metadataStepIndex =
    isMetadataScanning && metadataProgress.metadataPhaseStep > 0 ? metadataProgress.metadataPhaseStep : null;
  const metadataStepPrefix =
    isMetadataScanning && metadataStepIndex !== null ? `${metadataStepIndex}/${metadataSteps}: ` : "";
  const rawBarPercent = metadataProgress.metadataDisplayProgressPercent;
  const metadataBarPercent =
    metadataPhase === "geocoding"
      ? 100
      : isMetadataScanning && metadataPhaseProcessed > 0 && rawBarPercent === 0
        ? 1
        : rawBarPercent;
  const geocodingProgressPercent =
    metadataPhase === "geocoding" && metadataPhaseTotal > 0
      ? Math.min(100, Math.round((metadataPhaseProcessed / metadataPhaseTotal) * 100))
      : 0;
  const metadataTimeLeftText = useProgressEta({
    running: isMetadataScanning,
    jobId: metadataJobId,
    processed:
      metadataPhase === "preparing" ||
        metadataPhase === "scanning" ||
        metadataPhase === "large-files" ||
        metadataPhase === "hashing-large" ||
        metadataPhase === "geocoding" ||
        metadataPhase === "finalizing"
        ? metadataPhaseProcessed
        : metadataProgress.metadataProcessed,
    total:
      metadataPhase === "preparing" ||
        metadataPhase === "scanning" ||
        metadataPhase === "large-files" ||
        metadataPhase === "hashing-large" ||
        metadataPhase === "geocoding" ||
        metadataPhase === "finalizing"
        ? metadataPhaseTotal
        : metadataProgress.metadataTotal,
  });
  const primaryProgressPercent = metadataBarPercent;
  const unstampedFolderLine =
    metadataProgress.metadataScanScope === "incremental" && metadataProgress.metadataUnstampedFolderCount > 0
      ? `${formatCount(metadataProgress.metadataFoldersScanned)} ${UI_TEXT.metadataScanFoldersScanned}`
      : "";
  const failedText = failedClause(metadataProgress.metadataCounts.failed);
  const statsText =
    isMetadataScanning && (metadataPhase === "preparing" || metadataPhase === "large-files" || metadataPhase === "hashing-large")
      ? `${metadataProgress.metadataProgressLabel} ${formatCountRatio(metadataPhaseProcessed, metadataPhaseTotal)}`
      : isMetadataScanning && metadataPhase === "geocoding"
        ? `${metadataProgress.metadataProgressLabel} ${formatCountRatio(metadataPhaseProcessed, metadataPhaseTotal)}${progressClauseSeparator}With GPS: ${formatCount(metadataProgress.metadataGeoDataUpdated)}`
        : isMetadataScanning && metadataPhase === "finalizing"
          ? `${metadataProgress.metadataProgressLabel} ${formatCountRatio(metadataPhaseProcessed, metadataPhaseTotal)}`
          : `${metadataProgress.metadataProgressLabel ? `${metadataProgress.metadataProgressLabel} ` : ""}Processed: ${formatCountRatio(metadataProgress.metadataProcessed, metadataProgress.metadataTotal)}${progressClauseSeparator}New: ${formatCount(metadataProgress.metadataCounts.created)}${progressClauseSeparator}Updated: ${formatCount(metadataProgress.metadataCounts.updated)}${failedText ? `${progressClauseSeparator}${failedText}` : ""}${metadataProgress.metadataGpsGeocodingEnabled && metadataPhase !== "geocoding" ? `${progressClauseSeparator}With GPS: ${formatCount(metadataProgress.metadataGeoDataUpdated)}` : ""}`;
  const statsWithCatchUp = unstampedFolderLine
    ? `${statsText}${progressClauseSeparator}${unstampedFolderLine}`
    : statsText;
  const rightText = metadataTimeLeftText
    ? `${UI_TEXT.analysisTimeLeftLabel}: ${metadataTimeLeftText}`
    : null;

  return (
    <ProgressCardBody
      title={
        <>
          {metadataProgress.metadataScanFinalizing ? (
            <Loader2
              size={14}
              className="shrink-0 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          ) : null}
          <span className="min-w-0">
            {metadataStepPrefix}
            {metadataProgress.metadataCardTitle}
            {metadataProgress.metadataFolderName ? ` - ${metadataProgress.metadataFolderName}` : ""}
          </span>
        </>
      }
      action={
        <ProgressDockCloseButton
          title={isMetadataScanning ? UI_TEXT.cancelScan : "Close metadata scan status"}
          ariaLabel={isMetadataScanning ? UI_TEXT.cancelScan : "Close metadata scan status"}
          disabled={isMetadataScanning && !metadataJobId}
          onClick={() => {
            if (isMetadataScanning) {
              onCancelMetadataScan();
            }
            store.getState().setMetadataPanelVisible(false);
          }}
        />
      }
      progressPercent={primaryProgressPercent}
      ariaLabel={
        metadataPhase === "preparing"
          ? UI_TEXT.metadataScanPreparing
          : metadataPhase === "scanning"
            ? UI_TEXT.metadataScanScanning
            : metadataPhase === "large-files"
              ? UI_TEXT.metadataScanLargeFiles
            : metadataPhase === "hashing-large"
              ? UI_TEXT.metadataScanHashingLarge
            : metadataPhase === "finalizing"
              ? UI_TEXT.metadataScanFinalizing
            : "Metadata scan progress"
      }
      status={dockCardStatus({
        running: isMetadataScanning,
        jobError: null,
        files: { failed: metadataProgress.metadataCounts.failed, total: metadataProgress.metadataTotal },
        stoppedEarly:
          metadataProgress.metadataCounts.cancelled > 0 ||
          metadataProgress.metadataProcessed < metadataProgress.metadataTotal,
      })}
      statsText={statsWithCatchUp}
      rightText={rightText}
      showProgress={isMetadataScanning || metadataProgress.metadataTotal > 0}
      secondaryBarPercent={metadataPhase === "geocoding" ? geocodingProgressPercent : null}
      secondaryBarAriaLabel={UI_TEXT.metadataScanGeocoding}
      footer={
        ratingConflicts > 0 ? (
          <button type="button" onClick={onOpenRatingReview} className={buttonClass({ size: "sm", className: "mt-1.5" })}>
            {ratingConflicts === 1 ? "Review 1 rating" : `Review ${formatCount(ratingConflicts)} ratings`}
          </button>
        ) : null
      }
    />
  );
}
