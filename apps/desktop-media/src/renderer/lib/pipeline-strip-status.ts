import type { FolderAiCoverageReport, PhotoPendingFolderIconTint } from "../../shared/ipc";
import { pipelineWorkStatus, type WorkStatus } from "./work-status";

const PENDING_TINT_STATUS: Record<PhotoPendingFolderIconTint, WorkStatus> = {
  red: "failed",
  amber: "attention",
  green: "notStarted",
};

function isFinished(pipeline: FolderAiCoverageReport["photo"]): boolean {
  return pipeline.doneCount + pipeline.failedCount >= pipeline.totalImages;
}

/**
 * Color of the image analysis dot above the grid. While only image analysis is open and has started, it follows the setting
 * "Image analysis pending — folder icon", like the folder tree. The setting changes the color only: the text
 * beside the dot always comes from the counts. With "green" open image analysis is never urgent.
 */
export function photoStripStatus(coverage: FolderAiCoverageReport, tint: PhotoPendingFolderIconTint): WorkStatus {
  const { photo, face, semantic } = coverage;
  const status = pipelineWorkStatus(photo);
  // Work that was not started shows no word, so a colored dot could not be told from a finished one.
  if (status === "notStarted" || isFinished(photo)) return status;
  if (tint === "green") return PENDING_TINT_STATUS.green;
  const onlyAnalysisOpen =
    isFinished(face) && isFinished(semantic) && (face.doneCount > 0 || semantic.doneCount > 0);
  return onlyAnalysisOpen ? PENDING_TINT_STATUS[tint] : status;
}
