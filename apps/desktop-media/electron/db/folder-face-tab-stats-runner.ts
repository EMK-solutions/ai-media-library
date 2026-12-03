import type { FolderAiCoverageReport, FolderFaceSummary, FolderFaceSummaryStreamRowSpec } from "../../src/shared/ipc";
import type { FaceStatsSql } from "./face-stream-cancel-sql";
import { getFolderFaceTabCoverage } from "./folder-face-tab-coverage";
import { getFolderFaceSummary } from "./folder-face-summary";

/** Map a thrown scan error to the stream's cancelled token when the user hit X. */
export function faceStatsFailureMessage(error: unknown, cancelled: boolean): string {
  if (cancelled) return "cancelled";
  const message = error instanceof Error ? error.message : "Face summary stream failed";
  return message.toLowerCase().includes("cancel") ? "cancelled" : message;
}

/**
 * Coverage first, then face details. Returns before the detail query when cancel is set
 * so the media and status cells can stay on screen.
 */
export function runFaceTabStats(params: {
  database: FaceStatsSql;
  specs: FolderFaceSummaryStreamRowSpec[];
  includeVideosInFaceCoverage: boolean;
  isCancelled: () => boolean;
  onCoverage: (rowId: string, coverage: FolderAiCoverageReport) => void;
  onSummary: (rowId: string, summary: FolderFaceSummary) => void;
}): "done" | "cancelled" {
  for (const spec of params.specs) {
    if (params.isCancelled()) return "cancelled";
    const coverage = getFolderFaceTabCoverage({
      folderPath: spec.folderPath,
      recursive: spec.recursive,
      includeVideosInFaceCoverage: params.includeVideosInFaceCoverage,
      watchCancellation: true,
      database: params.database,
    });
    params.onCoverage(spec.rowId, coverage);
    if (params.isCancelled()) return "cancelled";
    const summary = getFolderFaceSummary({
      folderPath: spec.folderPath,
      recursive: spec.recursive,
      includeVideosInFaceSummary: params.includeVideosInFaceCoverage,
      watchCancellation: true,
      database: params.database,
    });
    params.onSummary(spec.rowId, summary);
  }
  return "done";
}
