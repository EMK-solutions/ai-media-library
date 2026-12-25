import { useCallback, useState } from "react";
import type { ScanFolderMetadataScope } from "../../shared/ipc";
import type { LoadFolderAiSummary } from "./use-folder-ai-summary-loader";

/** Folder scan with subfolders, started from the dashboard. The numbers load again when it ends. */
export function useFolderAiSummaryFolderScan(
  folderPath: string,
  load: LoadFolderAiSummary,
): { folderScanPending: boolean; runFolderScan: (scope: ScanFolderMetadataScope) => Promise<void> } {
  const [folderScanPending, setFolderScanPending] = useState(false);
  const runFolderScan = useCallback(
    async (scope: ScanFolderMetadataScope): Promise<void> => {
      if (!folderPath || folderScanPending) return;
      setFolderScanPending(true);
      try {
        await window.desktopApi.scanFolderMetadata({ folderPath, recursive: true, scanScope: scope });
        await load("refresh");
      } finally {
        setFolderScanPending(false);
      }
    },
    [folderPath, folderScanPending, load],
  );
  return { folderScanPending, runFolderScan };
}
