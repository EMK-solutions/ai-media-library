import type { DesktopStore } from "../stores/desktop-store";
import { whenDatabaseReady } from "../startup/database-startup-gate";

const pendingRefreshPaths = new Set<string>();
let refreshTimer: number | null = null;
let folderStatusRefreshTimer: number | null = null;

export function queueMetadataRefresh(store: DesktopStore, filePath: string): void {
  pendingRefreshPaths.add(filePath);
  if (refreshTimer !== null) return;
  refreshTimer = window.setTimeout(() => {
    const paths = Array.from(pendingRefreshPaths);
    pendingRefreshPaths.clear();
    refreshTimer = null;
    if (paths.length === 0) return;
    void whenDatabaseReady()
      .then(() => window.desktopApi.getMediaItemsByPaths(paths))
      .then((metadataByPath) => {
        store.setState((s) => {
          s.mediaMetadataByItemId = { ...s.mediaMetadataByItemId, ...metadataByPath };
        });
      })
      .catch(() => undefined);
  }, 250);
}

export function clearPendingRefreshTimers(): void {
  if (refreshTimer !== null) {
    window.clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  pendingRefreshPaths.clear();
  if (folderStatusRefreshTimer !== null) {
    window.clearTimeout(folderStatusRefreshTimer);
    folderStatusRefreshTimer = null;
  }
}

/** Reads the counts for the marks in the folder tree, for the jobs that the user selected. */
export async function refreshFolderStatusProgress(store: DesktopStore): Promise<void> {
  await whenDatabaseReady();
  const s = store.getState();
  const jobs = s.folderScanningSettings.folderStatusJobs;
  // An answer for an older choice of jobs. The changed setting has already asked again.
  const isOutdated = (): boolean =>
    store.getState().folderScanningSettings.folderStatusJobs.join("|") !== jobs.join("|");
  if (jobs.length === 0) return;
  const paths = new Set<string>(s.libraryRoots);
  for (const expandedPath of s.expandedFolders) {
    paths.add(expandedPath);
    for (const child of s.childrenByPath[expandedPath] ?? []) {
      paths.add(child.path);
    }
  }
  const list = [...paths].filter(Boolean);
  if (list.length === 0) {
    return;
  }
  if (s.folderStatusUnavailable) {
    store.setState((st) => {
      st.folderStatusUnavailable = false;
    });
  }
  try {
    const progressByPath = await window.desktopApi.getFolderStatusProgress(list, [...jobs]);
    if (isOutdated()) return;
    store.setState((st) => {
      Object.assign(st.folderStatusProgressByPath, progressByPath);
      st.folderStatusUnavailable = false;
    });
  } catch (error) {
    console.warn("[folder-status] reading the counts failed", error);
    if (isOutdated()) return;
    store.setState((st) => {
      st.folderStatusUnavailable = true;
    });
  }
}

/** Joins the calls of 250 ms, because a rotation job reports its end twice. */
export function queueFolderStatusRefresh(store: DesktopStore): void {
  if (folderStatusRefreshTimer !== null) return;
  folderStatusRefreshTimer = window.setTimeout(() => {
    folderStatusRefreshTimer = null;
    void refreshFolderStatusProgress(store);
  }, 250);
}

export async function refreshFolderAnalysisStatuses(store: DesktopStore): Promise<void> {
  await whenDatabaseReady();
  await Promise.all([
    window.desktopApi
      .getFolderAnalysisStatuses()
      .then((statuses) => {
        store.setState((s) => {
          s.folderAnalysisByPath = statuses;
        });
      })
      .catch(() => undefined),
    refreshFolderStatusProgress(store).catch(() => undefined),
  ]);
}

export async function refreshMetadataForItems(
  store: DesktopStore,
  items: Array<{ id: string }>,
): Promise<void> {
  const paths = items.map((i) => i.id);
  try {
    const metadata = await window.desktopApi.getMediaItemsByPaths(paths);
    store.setState((s) => {
      s.mediaMetadataByItemId = { ...s.mediaMetadataByItemId, ...metadata };
    });
  } catch {
    // Keep existing cache; replacing the whole map dropped unrelated paths and broke viewer face tags.
  }
}
