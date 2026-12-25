import type { ReactElement } from "react";
import { DuplicateFilesByFolderLoadingPanel } from "./duplicate-files-by-folder-panel";
import { DuplicateFilesHeader } from "./duplicate-files-header";

export function DesktopDuplicateFilesScanningShell({
  folderPath,
  recursive,
  onClose,
}: {
  folderPath: string;
  recursive: boolean;
  onClose: () => void;
}): ReactElement {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      <DuplicateFilesHeader
        folderPath={folderPath}
        recursive={recursive}
        backLabel="Exit duplicates view"
        onBack={onClose}
        viewMode="by-folder"
      />
      <div className="min-h-0 flex-1 overflow-auto px-4 pt-3 pb-14">
        <DuplicateFilesByFolderLoadingPanel />
      </div>
    </div>
  );
}
