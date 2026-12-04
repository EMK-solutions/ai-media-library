import type {
  FolderAiSummaryCacheSaveRequest,
  FolderAiSummaryCacheSnapshot,
} from "../../shared/ipc";
import {
  type FolderAiSummaryCachePolicy,
  folderAiSummaryCachePathAffected,
  isFolderAiSummaryCacheFresh,
  normalizeFolderAiSummaryCachePath,
} from "../../shared/folder-ai-summary-cache";
import { UI_TEXT } from "./ui-text";

const snapshots = new Map<string, FolderAiSummaryCacheSnapshot>();

export function readFolderAiSummaryMemorySnapshot(
  folderPath: string,
  policy: FolderAiSummaryCachePolicy,
  nowMs: number,
): FolderAiSummaryCacheSnapshot | null {
  const key = normalizeFolderAiSummaryCachePath(folderPath);
  const snapshot = key ? snapshots.get(key) : undefined;
  if (!snapshot) return null;
  if (snapshot.fingerprint !== policy.fingerprint) return null;
  if (!isFolderAiSummaryCacheFresh(snapshot.computedAtMs, policy.ttlHours, nowMs)) return null;
  return snapshot;
}

export function writeFolderAiSummaryMemorySnapshot(snapshot: FolderAiSummaryCacheSnapshot): void {
  const key = normalizeFolderAiSummaryCachePath(snapshot.folderPath);
  if (!key) return;
  snapshots.set(key, snapshot);
}

export function invalidateFolderAiSummaryMemorySnapshots(changedPaths: string[]): void {
  for (const key of [...snapshots.keys()]) {
    if (changedPaths.some((changedPath) => folderAiSummaryCachePathAffected(key, changedPath))) {
      snapshots.delete(key);
    }
  }
}

export function clearFolderAiSummaryMemorySnapshots(): void {
  snapshots.clear();
}

export async function persistFolderAiSummarySnapshot(
  request: FolderAiSummaryCacheSaveRequest,
): Promise<FolderAiSummaryCacheSnapshot | null> {
  const saved = await window.desktopApi.saveFolderAiSummaryCache(request);
  if (!saved) return null;
  const snapshot: FolderAiSummaryCacheSnapshot = {
    ...request,
    computedAtMs: saved.computedAtMs,
    fingerprint: saved.fingerprint,
  };
  writeFolderAiSummaryMemorySnapshot(snapshot);
  return snapshot;
}

export async function invalidateFolderAiSummarySnapshots(changedPaths: string[]): Promise<void> {
  invalidateFolderAiSummaryMemorySnapshots(changedPaths);
  await window.desktopApi.invalidateFolderAiSummaryCache(changedPaths);
}

export async function readPersistedFolderAiSummarySnapshot(
  folderPath: string,
  policy: FolderAiSummaryCachePolicy,
  nowMs: number,
): Promise<FolderAiSummaryCacheSnapshot | null> {
  const snapshot = await window.desktopApi.getFolderAiSummaryCache(folderPath);
  if (!snapshot) return null;
  if (snapshot.fingerprint !== policy.fingerprint) return null;
  if (!isFolderAiSummaryCacheFresh(snapshot.computedAtMs, policy.ttlHours, nowMs)) return null;
  writeFolderAiSummaryMemorySnapshot(snapshot);
  return snapshot;
}

function withCount(template: string, count: number): string {
  return template.replace("{count}", String(count));
}

/** Age of a stored summary. Separate from the amber "scan outdated" warning. */
export function formatFolderAiSummaryUpdatedAgo(computedAtMs: number, nowMs: number): string {
  const seconds = Math.max(0, Math.round((nowMs - computedAtMs) / 1000));
  if (seconds < 45) return UI_TEXT.folderAiSummaryUpdatedJustNow;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return minutes <= 1
      ? UI_TEXT.folderAiSummaryUpdatedOneMinuteAgo
      : withCount(UI_TEXT.folderAiSummaryUpdatedMinutesAgo, minutes);
  }
  const hours = Math.round(minutes / 60);
  if (hours < 36) {
    return hours <= 1
      ? UI_TEXT.folderAiSummaryUpdatedOneHourAgo
      : withCount(UI_TEXT.folderAiSummaryUpdatedHoursAgo, hours);
  }
  const days = Math.max(1, Math.round(hours / 24));
  return days <= 1
    ? UI_TEXT.folderAiSummaryUpdatedOneDayAgo
    : withCount(UI_TEXT.folderAiSummaryUpdatedDaysAgo, days);
}
