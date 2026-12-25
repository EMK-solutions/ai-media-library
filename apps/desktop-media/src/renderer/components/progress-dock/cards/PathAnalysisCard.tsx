import type { ReactElement } from "react";
import { UI_TEXT } from "../../../lib/ui-text";
import { failedClause, formatCountRatio, joinProgressClauses } from "../../../lib/progress-stats-format";
import type { DesktopStore } from "../../../stores/desktop-store";
import { dockCardStatus } from "../../../lib/dock-card-status";
import { ProgressDockCloseButton } from "../ProgressDockCloseButton";
import { useProgressEta } from "./use-progress-eta";
import { ProgressCardBody } from "./ProgressCardBody";

interface PathAnalysisCardProps {
  store: DesktopStore;
  isPathAnalysisRunning: boolean;
  pathAnalysisJobId: string | null;
  /** Files that worked. */
  pathAnalysisProcessed: number;
  pathAnalysisFailed: number;
  pathAnalysisTotal: number;
  pathAnalysisFolderPath: string | null;
  pathAnalysisError: string | null;
  onCancelPathAnalysis: () => void;
}

export function PathAnalysisCard({
  store,
  isPathAnalysisRunning,
  pathAnalysisJobId,
  pathAnalysisProcessed,
  pathAnalysisFailed,
  pathAnalysisTotal,
  pathAnalysisFolderPath,
  pathAnalysisError,
  onCancelPathAnalysis,
}: PathAnalysisCardProps): ReactElement {
  const finishedFiles = pathAnalysisProcessed + pathAnalysisFailed;
  const pathPercent =
    pathAnalysisTotal > 0 ? Math.min(100, Math.round((finishedFiles / pathAnalysisTotal) * 100)) : 0;
  const pathAnalysisTimeLeftText = useProgressEta({
    running: isPathAnalysisRunning,
    jobId: pathAnalysisJobId,
    processed: finishedFiles,
    total: pathAnalysisTotal,
  });
  const rightText = pathAnalysisTimeLeftText
    ? `${UI_TEXT.analysisTimeLeftLabel}: ${pathAnalysisTimeLeftText}`
    : null;

  return (
    <ProgressCardBody
      title={`${UI_TEXT.progressPathAnalysisTitle}${
        pathAnalysisFolderPath ? ` - ${pathAnalysisFolderPath.split(/[\\/]/).pop()}` : ""
      }`}
      action={
        <ProgressDockCloseButton
          title={isPathAnalysisRunning ? "Cancel path metadata extraction" : "Close"}
          ariaLabel={isPathAnalysisRunning ? "Cancel path metadata extraction" : "Close"}
          disabled={isPathAnalysisRunning && !pathAnalysisJobId}
          onClick={() => {
            if (isPathAnalysisRunning) {
              onCancelPathAnalysis();
            }
            store.setState((s) => {
              s.pathAnalysisPanelVisible = false;
              s.pathAnalysisError = null;
            });
          }}
        />
      }
      progressPercent={pathPercent}
      ariaLabel="Path LLM progress"
      status={dockCardStatus({
        running: isPathAnalysisRunning,
        jobError: pathAnalysisError,
        files: { failed: pathAnalysisFailed, total: pathAnalysisTotal },
        stoppedEarly: finishedFiles < pathAnalysisTotal,
      })}
      statsText={joinProgressClauses([
        `Processed: ${formatCountRatio(finishedFiles, pathAnalysisTotal)}`,
        failedClause(pathAnalysisFailed),
      ])}
      rightText={rightText}
      error={pathAnalysisError}
      showProgress={isPathAnalysisRunning || pathAnalysisTotal > 0}
    />
  );
}
