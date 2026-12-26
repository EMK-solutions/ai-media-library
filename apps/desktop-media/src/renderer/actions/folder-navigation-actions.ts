import { prepareFolderDashboard } from "../lib/navigation-main-pane";
import { showPrimarySection } from "../lib/navigation-state";
import type { UpdateNavigation } from "../types/navigation-types";
import type { MainPaneActions } from "./main-pane-actions";

/** Apart from the other navigation actions, because these need the folder tree handlers. */
export interface FolderNavigationActions {
  openFolder: (folderPath: string) => Promise<void>;
  openFolderDashboard: (folderPath: string) => void;
  /** The tree shows beside every page, so its menu makes Folders active and closes the page in front. */
  openDashboardFromTree: (folderPath: string) => void;
  findDuplicatesFromTree: (folderPath: string, recursive: boolean) => Promise<void>;
}

export function createFolderNavigationActions(deps: {
  update: UpdateNavigation;
  folderTree: {
    handleSelectFolder: (folderPath: string) => Promise<void>;
    handleOpenFolderAiSummary: (folderPath: string) => void;
  };
  checkDuplicateFiles: MainPaneActions["checkDuplicateFiles"];
}): FolderNavigationActions {
  const { update, folderTree, checkDuplicateFiles } = deps;
  /** Leaves duplicates, Documents and Insights open. The handler shows the dashboard itself. */
  const openFolderDashboard = (folderPath: string): void => {
    update(prepareFolderDashboard);
    folderTree.handleOpenFolderAiSummary(folderPath);
  };
  return {
    async openFolder(folderPath) {
      update((state) => showPrimarySection(state, "folders"));
      await folderTree.handleSelectFolder(folderPath);
    },
    openFolderDashboard,
    openDashboardFromTree(folderPath) {
      update((state) => showPrimarySection(state, "folders"));
      openFolderDashboard(folderPath);
    },
    async findDuplicatesFromTree(folderPath, recursive) {
      update((state) => showPrimarySection(state, "folders"));
      await checkDuplicateFiles({ folderPath, recursive, fromInsights: false });
    },
  };
}
