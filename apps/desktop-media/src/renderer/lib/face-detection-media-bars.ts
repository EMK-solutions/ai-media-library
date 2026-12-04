import { formatCount, formatCountRatio, joinProgressClauses } from "./progress-stats-format";
import { faceDetectionStatGroups, type FaceDetectionStatGroup } from "./face-detection-progress-stats";

export interface FaceDetectionMediaBars {
  imagePercent: number;
  videoPercent: number;
  imageLabel: string;
  videoLabel: string;
}

/** Two labeled bars when a face-detection run includes both images and videos. */
export function faceDetectionMediaBars(details: unknown): FaceDetectionMediaBars | null {
  if (isCounting(details)) return null;
  const groups = faceDetectionStatGroups(details);
  if (!groups.images || !groups.videos) return null;
  const skipped = detailNumber(details, "skipped");
  const failed = detailNumber(details, "failed");
  const extras = joinProgressClauses([
    `Skipped: ${formatCount(skipped)}`,
    failed > 0 ? `Failed: ${formatCount(failed)}` : "",
  ]);
  return {
    imagePercent: phasePercent(groups.images.processed, groups.images.total, groups.videos.processed === 0),
    videoPercent: phasePercent(groups.videos.processed, groups.videos.total, groups.images.processed >= groups.images.total),
    imageLabel: joinProgressClauses([mediaBarLabel("Images", groups.images), extras]),
    videoLabel: mediaBarLabel("Videos", groups.videos),
  };
}

function mediaBarLabel(kind: string, group: FaceDetectionStatGroup): string {
  return joinProgressClauses([
    `${kind} ${formatCountRatio(group.processed, group.total)}`,
    `with faces: ${formatCount(group.withFaces)}`,
  ]);
}

function phasePercent(processed: number, total: number, showIdleSliver: boolean): number {
  if (total <= 0) return 0;
  if (processed >= total) return 100;
  if (processed <= 0) return showIdleSliver ? 2 : 0;
  const percent = Math.round((processed / total) * 100);
  return percent < 2 ? 2 : percent;
}

function isCounting(details: unknown): boolean {
  return typeof details === "object" && details !== null && (details as Record<string, unknown>).countingFiles === true;
}

function detailNumber(details: unknown, key: string): number {
  if (typeof details !== "object" || details === null) return 0;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
