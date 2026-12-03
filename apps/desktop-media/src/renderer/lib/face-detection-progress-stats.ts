import { formatCount, formatCountRatio } from "./progress-stats-format";

export interface FaceDetectionStatGroup {
  processed: number;
  total: number;
  withFaces: number;
}

export interface FaceDetectionStatGroups {
  images: FaceDetectionStatGroup | null;
  videos: FaceDetectionStatGroup | null;
}

export interface FaceDetectionFollowUpProgress {
  title: string;
  percent: number;
  processed: number;
  total: number;
}

/** Image and video groups for the face-detection dock line. A total of 0 omits that group. */
export function faceDetectionStatGroups(details: unknown): FaceDetectionStatGroups {
  return {
    images: statGroup(details, "imageProcessed", "imageTotal", "imagesWithFaces"),
    videos: statGroup(details, "videoProcessed", "videoTotal", "videosWithFaces"),
  };
}

export function formatFaceDetectionStatsText(
  details: unknown,
  processed: number,
  total: number | null,
): string {
  const groups = faceDetectionStatGroups(details);
  if (!groups.images && !groups.videos) {
    const fallback =
      total != null ? formatCountRatio(processed, total) : `${formatCount(processed)} / ?`;
    return `Processed: ${fallback} images`;
  }
  const parts = ["Processed:"];
  if (groups.images) parts.push(formatFaceDetectionGroupText(groups.images));
  if (groups.images && groups.videos) parts.push("|");
  if (groups.videos) parts.push(formatFaceDetectionGroupText(groups.videos));
  return parts.join(" ");
}

export function formatFaceDetectionGroupText(group: FaceDetectionStatGroup): string {
  return `${formatCountRatio(group.processed, group.total)}, with faces: ${formatCount(group.withFaces)}`;
}

/** Percent of sampled video frames already finished, or null when this file has no frame total. */
export function currentFileFramePercent(details: unknown): number | null {
  const total = numberDetail(details, "currentFileFrameTotal");
  if (total <= 0) return null;
  const processed = Math.min(total, Math.max(0, numberDetail(details, "currentFileFrameProcessed")));
  return Math.round((processed / total) * 100);
}

export function currentFileLineText(fileName: string, details: unknown): string {
  const percent = currentFileFramePercent(details) ?? currentFileProgressPercent(details);
  return percent == null ? fileName : `${fileName} (${percent}%)`;
}

/** Percent reported for the file in progress, such as whisper-cli audio progress. */
export function currentFileProgressPercent(details: unknown): number | null {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as Record<string, unknown>).currentFileProgressPercent;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Second-bar progress after the file loop. A missing title or a zero total hides the bar. */
export function faceDetectionFollowUpProgress(details: unknown): FaceDetectionFollowUpProgress | null {
  const title = stringDetail(details, "followUpTitle");
  const total = numberDetail(details, "followUpTotal");
  if (!title || total <= 0) return null;
  const processed = Math.min(total, Math.max(0, numberDetail(details, "followUpProcessed")));
  return {
    title,
    processed,
    total,
    percent: Math.round((processed / total) * 100),
  };
}

function statGroup(
  details: unknown,
  processedKey: string,
  totalKey: string,
  withFacesKey: string,
): FaceDetectionStatGroup | null {
  const total = numberDetail(details, totalKey);
  if (total <= 0) return null;
  return {
    processed: numberDetail(details, processedKey),
    total,
    withFaces: numberDetail(details, withFacesKey),
  };
}

function numberDetail(details: unknown, key: string): number {
  if (typeof details !== "object" || details === null) return 0;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function stringDetail(details: unknown, key: string): string | null {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}
