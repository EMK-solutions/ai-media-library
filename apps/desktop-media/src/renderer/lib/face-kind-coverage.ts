import type { FolderAiCoverageReport, FolderAiPipelineCounts, FolderFaceKindCoverage } from "../../shared/ipc";
import { pipelineIsComplete } from "./folder-ai-summary-formatters";

export const EMPTY_FACE_PIPELINE: FolderAiPipelineCounts = {
  doneCount: 0,
  failedCount: 0,
  totalImages: 0,
  label: "empty",
};

/** Shown in place of a count or status when that media kind has nothing in scope. */
export const FACE_KIND_ABSENT_MARK = "—";

export function resolveFaceKinds(coverage: Pick<FolderAiCoverageReport, "face" | "faceKinds">): FolderFaceKindCoverage {
  if (coverage.faceKinds) return coverage.faceKinds;
  return {
    images: coverage.face,
    videos: EMPTY_FACE_PIPELINE,
    videosInScope: false,
  };
}

export function pipelineHasPendingWork(pipeline: FolderAiPipelineCounts): boolean {
  return (
    pipeline.totalImages > 0 &&
    (pipeline.label === "partial" || pipeline.label === "not_done") &&
    !pipelineIsComplete(pipeline)
  );
}

/** Play is available when an in-scope kind still has files that have not been attempted. */
export function faceKindsNeedRun(kinds: FolderFaceKindCoverage): boolean {
  return pipelineHasPendingWork(kinds.images) || (kinds.videosInScope && pipelineHasPendingWork(kinds.videos));
}

export function showImageFaceDetails(images: FolderAiPipelineCounts): boolean {
  return images.totalImages > 0 && images.label !== "not_done";
}

/** Image face histograms stay blank until detection has produced a successful image. */
export function hideImageFaceDetailColumns(images: FolderAiPipelineCounts): boolean {
  return (
    images.totalImages > 0 &&
    (images.label === "not_done" ||
      (images.label === "partial" && images.doneCount === 0 && !pipelineIsComplete(images)))
  );
}

/** True when the video line should explain that detection is turned off and the folder has videos. */
export function videoFaceDashIsOff(kinds: FolderFaceKindCoverage, videoFileCount: number): boolean {
  return !kinds.videosInScope && videoFileCount > 0;
}

/** Matches card status tones: not done, then partial, then done. Empty stays at 0. */
function toneRank(pipeline: FolderAiPipelineCounts): number {
  const complete = pipelineIsComplete(pipeline);
  if ((pipeline.label === "done" || (pipeline.label === "partial" && complete)) && pipeline.totalImages > 0) {
    return 1;
  }
  if (pipeline.label === "partial" && pipeline.totalImages > 0) return 2;
  if (pipeline.label === "not_done" && pipeline.totalImages > 0) return 3;
  return 0;
}

function completionRatio(pipeline: FolderAiPipelineCounts): number {
  if (pipeline.totalImages <= 0) return 1;
  const processed = Math.min(pipeline.doneCount + pipeline.failedCount, pipeline.totalImages);
  return processed / pipeline.totalImages;
}

/**
 * Card icon pipeline. Not-done beats partial, partial beats done, and an empty kind is ignored.
 * When both kinds are partial, the lower completion ratio wins.
 */
export function worseFacePipeline(kinds: FolderFaceKindCoverage): FolderAiPipelineCounts {
  const candidates = [kinds.images];
  if (kinds.videosInScope) candidates.push(kinds.videos);
  return candidates.reduce((worse, next) => {
    const worseRank = toneRank(worse);
    const nextRank = toneRank(next);
    if (nextRank > worseRank) return next;
    if (nextRank < worseRank) return worse;
    if (nextRank === 2 && completionRatio(next) < completionRatio(worse)) return next;
    return worse;
  });
}
