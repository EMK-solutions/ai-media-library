import type { SemanticSearchSlice } from "@emk/media-store";
import type { ReactElement } from "react";
import type { SemanticIndexEtaState } from "../../../hooks/use-eta-tracking";
import { UI_TEXT } from "../../../lib/ui-text";
import { failedClause, formatCount, formatCountRatio, joinProgressClauses } from "../../../lib/progress-stats-format";
import type { DesktopStore } from "../../../stores/desktop-store";
import { dockCardStatus } from "../../../lib/dock-card-status";
import { ProgressDockCloseButton } from "../ProgressDockCloseButton";
import { ProgressCardBody } from "./ProgressCardBody";

interface SemanticIndexCardProps {
  store: DesktopStore;
  semanticIndexEta: SemanticIndexEtaState;
  isSemanticIndexing: boolean;
  semanticIndexJobId: string | null;
  /** After a finished run this lists why single files failed. Otherwise the job itself failed. */
  semanticIndexError: string | null;
  semanticIndexCompleted: boolean;
  semanticIndexCurrentFolderPath: string | null;
  semanticIndexPhase: SemanticSearchSlice["semanticIndexPhase"];
  onCancelSemanticIndex: () => void;
}

export function SemanticIndexCard({
  store,
  semanticIndexEta,
  isSemanticIndexing,
  semanticIndexJobId,
  semanticIndexError,
  semanticIndexCompleted,
  semanticIndexCurrentFolderPath,
  semanticIndexPhase,
  onCancelSemanticIndex,
}: SemanticIndexCardProps): ReactElement {
  const { failed, cancelled } = semanticIndexEta.semanticIndexCounts;
  const jobError = semanticIndexCompleted ? null : semanticIndexError;
  const foundCount = Math.max(
    0,
    semanticIndexEta.semanticIndexProcessed - failed - cancelled,
  );
  const titlePrefix =
    isSemanticIndexing && semanticIndexPhase === "initializing-model"
      ? "1/2: "
      : isSemanticIndexing && semanticIndexPhase === "indexing"
        ? "2/2: "
        : "";
  const shouldShowProgress = isSemanticIndexing || semanticIndexEta.semanticIndexItems.length > 0;
  const progressPercent = semanticIndexEta.semanticIndexProgressPercent;
  const statsText = joinProgressClauses([
    `Processed: ${formatCountRatio(semanticIndexEta.semanticIndexProcessed, semanticIndexEta.semanticIndexTotal)}`,
    `Embedded: ${formatCount(foundCount)}`,
    failedClause(failed),
    cancelled > 0 ? `Cancelled: ${formatCount(cancelled)}` : "",
  ]);
  const rightText = semanticIndexEta.semanticIndexTimeLeftText
    ? `${UI_TEXT.analysisTimeLeftLabel}: ${semanticIndexEta.semanticIndexTimeLeftText}`
    : null;

  return (
    <ProgressCardBody
      title={`${titlePrefix}${UI_TEXT.semanticIndexPanelTitle}${
        isSemanticIndexing && semanticIndexCurrentFolderPath
          ? ` - ${semanticIndexCurrentFolderPath.split(/[\\/]/).pop()}`
          : ""
      }`}
      action={
        <ProgressDockCloseButton
          title={isSemanticIndexing ? UI_TEXT.cancelSemanticIndex : "Close AI search indexing status"}
          ariaLabel={isSemanticIndexing ? UI_TEXT.cancelSemanticIndex : "Close AI search indexing status"}
          disabled={isSemanticIndexing && !semanticIndexJobId}
          onClick={() => {
            if (isSemanticIndexing) {
              onCancelSemanticIndex();
            }
            store.getState().setSemanticIndexPanelVisible(false);
          }}
        />
      }
      progressPercent={progressPercent}
      ariaLabel="AI search indexing progress"
      status={dockCardStatus({
        running: isSemanticIndexing,
        jobError,
        files: { failed, total: semanticIndexEta.semanticIndexTotal },
        stoppedEarly:
          cancelled > 0 ||
          semanticIndexEta.semanticIndexProcessed < semanticIndexEta.semanticIndexTotal,
      })}
      statsText={statsText}
      rightText={rightText}
      error={jobError}
      footer={semanticIndexCompleted ? semanticIndexError : null}
      showProgress={shouldShowProgress}
    />
  );
}
