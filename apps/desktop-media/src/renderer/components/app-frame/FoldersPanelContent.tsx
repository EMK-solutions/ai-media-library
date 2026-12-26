import type { ReactElement } from "react";
import { useAppPanelItemSelect } from "@emk/app-nav";
import type { DesktopPipelineHandlers } from "../../hooks/use-desktop-pipeline-handlers";
import { useDesktopStore } from "../../stores/desktop-store";
import { DesktopFoldersSidebarPanel } from "../DesktopFoldersSidebarPanel";

export interface FolderPanelActions {
  addLibraryFolder: () => Promise<void>;
  toggleExpand: (folderPath: string) => Promise<void>;
  openFolder: (folderPath: string) => Promise<void>;
  openDashboard: (folderPath: string) => void;
  findDuplicates: (folderPath: string, recursive: boolean) => void;
  removeLibraryFolder: (rootPath: string) => void;
}

/** The folder tree below "Folders". It reads the folder status itself, so that progress does not render the app. */
export function FoldersPanelContent({
  active,
  actions,
  pipeline,
}: {
  /** Folders is the open page. Otherwise no folder is marked. */
  active: boolean;
  actions: FolderPanelActions;
  pipeline: DesktopPipelineHandlers;
}): ReactElement {
  const libraryRoots = useDesktopStore((state) => state.libraryRoots);
  const selectedFolder = useDesktopStore((state) => (active ? state.selectedFolder : null));
  const expandedFolders = useDesktopStore((state) => state.expandedFolders);
  const childrenByPath = useDesktopStore((state) => state.childrenByPath);
  const folderAnalysisByPath = useDesktopStore((state) => state.folderAnalysisByPath);
  const folderStatusProgressByPath = useDesktopStore((state) => state.folderStatusProgressByPath);
  const onItemSelect = useAppPanelItemSelect();

  return (
    <div className="px-2">
      <DesktopFoldersSidebarPanel
        libraryRoots={libraryRoots}
        selectedFolder={selectedFolder}
        expandedFolders={expandedFolders}
        childrenByPath={childrenByPath}
        folderAnalysisByPath={folderAnalysisByPath}
        folderStatusProgressByPath={folderStatusProgressByPath}
        pipeline={pipeline}
        handleAddLibrary={actions.addLibraryFolder}
        handleToggleExpand={actions.toggleExpand}
        handleSelectFolder={(folderPath) => {
          const opened = actions.openFolder(folderPath);
          onItemSelect();
          return opened;
        }}
        handleRemoveLibrary={actions.removeLibraryFolder}
        handleOpenFolderAiSummary={(folderPath) => {
          actions.openDashboard(folderPath);
          onItemSelect();
        }}
        handleCheckDuplicateFiles={(folderPath, recursive) => {
          actions.findDuplicates(folderPath, recursive);
          onItemSelect();
        }}
      />
    </div>
  );
}
