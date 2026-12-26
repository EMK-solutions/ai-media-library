/** Shared by the tests that remove a folder: a fake main process. */
import { vi } from "vitest";
import type { FolderRecordsDesktopApi, ForgetFolderRecordsProgress } from "../../shared/folder-records-ipc";
import type { RunningWorkItem } from "../../shared/library-profile-ipc";

export const runningJobs = (count: number): RunningWorkItem[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `j${index}`,
    kind: "job" as const,
    label: `Job ${index + 1}`,
    state: "running" as const,
  }));

export const refusedForWork = (count: number) => ({
  ok: false as const,
  reason: "running-work" as const,
  message: "Deleting stops the work that is running.",
  runningWork: runningJobs(count),
});

/** `sendProgress` reaches whoever listens. `listeners` holds who has not stopped yet. */
export function fakeFolderRecords(itemCount: number) {
  const listeners = new Set<(progress: ForgetFolderRecordsProgress) => void>();
  const folderRecords = {
    count: vi.fn<FolderRecordsDesktopApi["count"]>(async () => ({ ok: true, itemCount })),
    forget: vi.fn<FolderRecordsDesktopApi["forget"]>(async () => ({ ok: true, itemCount })),
    onProgress: vi.fn<FolderRecordsDesktopApi["onProgress"]>((listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
  };
  const sendProgress = (deletedCount: number, totalCount: number): void =>
    listeners.forEach((listener) => listener({ deletedCount, totalCount }));
  return { folderRecords, listeners, sendProgress };
}
