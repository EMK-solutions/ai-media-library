import { formatCount, formatCountRatio, joinProgressClauses } from "./progress-stats-format";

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
  if (isCountingDetails(details) || ((total == null || total <= 0) && !hasFaceGroup(details))) {
    const label = stringDetail(details, "countingLabel") ?? "Counting images and videos";
    if (total != null && total > 0 && label === "Counting images and videos") {
      return `${label}. Folders: ${formatCountRatio(processed, total)}`;
    }
    if (total != null && total > 0) return `${label} ${formatCountRatio(processed, total)}`;
    return label;
  }
  const groups = faceDetectionStatGroups(details);
  if (!groups.images && !groups.videos) {
    const fallback =
      total != null ? formatCountRatio(processed, total) : `${formatCount(processed)} / ?`;
    return `Processed: ${fallback} images`;
  }
  const clause = joinProgressClauses([
    groups.images ? formatFaceDetectionGroupText(groups.images) : "",
    groups.videos ? formatFaceDetectionGroupText(groups.videos) : "",
  ]);
  return `Processed: ${clause}`;
}

export function formatFaceDetectionGroupText(group: FaceDetectionStatGroup): string {
  return joinProgressClauses([
    formatCountRatio(group.processed, group.total),
    `with faces: ${formatCount(group.withFaces)}`,
  ]);
}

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

export function currentFileProgressPercent(details: unknown): number | null {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as Record<string, unknown>).currentFileProgressPercent;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}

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

function isCountingDetails(details: unknown): boolean {
  return typeof details === "object" && details !== null && (details as Record<string, unknown>).countingFiles === true;
}

function hasFaceGroup(details: unknown): boolean {
  const groups = faceDetectionStatGroups(details);
  return groups.images != null || groups.videos != null;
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
