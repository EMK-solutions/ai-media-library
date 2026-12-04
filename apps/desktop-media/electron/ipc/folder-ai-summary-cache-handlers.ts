import { ipcMain } from "electron";
import {
  IPC_CHANNELS,
  type FolderAiSummaryCacheSaveRequest,
  type FolderAiSummaryCacheSaveResult,
  type FolderAiSummaryCacheSnapshot,
} from "../../src/shared/ipc";
import {
  invalidateStoredFolderAiSummaryCache,
  readFreshFolderAiSummarySnapshot,
  saveFreshFolderAiSummarySnapshot,
} from "../lib/folder-ai-summary-cache-store";

export function registerFolderAiSummaryCacheHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.getFolderAiSummaryCache,
    async (_event, folderPath: string): Promise<FolderAiSummaryCacheSnapshot | null> => {
      const normalized = folderPath?.trim();
      if (!normalized) return null;
      return readFreshFolderAiSummarySnapshot(normalized);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.saveFolderAiSummaryCache,
    async (_event, request: FolderAiSummaryCacheSaveRequest): Promise<FolderAiSummaryCacheSaveResult | null> => {
      if (!request?.folderPath?.trim()) return null;
      return saveFreshFolderAiSummarySnapshot(request);
    },
  );

  ipcMain.handle(IPC_CHANNELS.invalidateFolderAiSummaryCache, async (_event, folderPaths: unknown): Promise<void> => {
    if (!Array.isArray(folderPaths)) return;
    const paths = folderPaths.filter((folderPath): folderPath is string => typeof folderPath === "string");
    invalidateStoredFolderAiSummaryCache(paths);
  });
}
