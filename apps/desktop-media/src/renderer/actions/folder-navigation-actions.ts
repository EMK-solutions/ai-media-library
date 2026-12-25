import { prepareFolderDashboard } from "../lib/navigation-main-pane";
import { showPrimarySection } from "../lib/navigation-state";
import type { UpdateNavigation } from "../types/navigation-types";

/** Apart from the other navigation actions, because these need the folder tree handlers. */
export interface FolderNavigationActions {
  openFolder: (folderPath: string) => Promise<void>;
  openFolderDashboard: (folderPath: string) => void;
}

export function createFolderNavigationActions(deps: {
  update: UpdateNavigation;
  folderTree: {
    handleSelectFolder: (folderPath: string) => Promise<void>;
    handleOpenFolderAiSummary: (folderPath: string) => void;
  };
}): FolderNavigationActions {
  const { update, folderTree } = deps;
  return {
    async openFolder(folderPath) {
      update((state) => showPrimarySection(state, "folders"));
      await folderTree.handleSelectFolder(folderPath);
    },
    /** Leaves duplicates, Documents and Insights open. The handler shows the dashboard itself. */
    openFolderDashboard(folderPath) {
      update(prepareFolderDashboard);
      folderTree.handleOpenFolderAiSummary(folderPath);
    },
  };
}
