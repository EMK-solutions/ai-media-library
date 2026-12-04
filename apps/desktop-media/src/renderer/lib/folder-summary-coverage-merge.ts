import type { FolderAiCoverageReport, FolderSummaryCardId } from "../../shared/ipc";

/** Copy only the dashboard cards a finished pipeline is allowed to refresh. */
export function mergeFolderCoverageSections(
  current: FolderAiCoverageReport,
  next: FolderAiCoverageReport,
  sections: readonly FolderSummaryCardId[],
): FolderAiCoverageReport {
  let merged = current;
  for (const section of sections) {
    merged = mergeOne(merged, next, section);
  }
  return merged;
}

function mergeOne(
  current: FolderAiCoverageReport,
  next: FolderAiCoverageReport,
  section: FolderSummaryCardId,
): FolderAiCoverageReport {
  if (section === "photo") return { ...current, totalImages: next.totalImages, photo: next.photo };
  if (section === "face") return { ...current, face: next.face, faceKinds: next.faceKinds };
  if (section === "semantic") return { ...current, semantic: next.semantic };
  if (section === "rotation") return { ...current, rotation: next.rotation };
  if (section === "speech") return { ...current, speech: next.speech };
  return { ...current, geo: next.geo };
}
