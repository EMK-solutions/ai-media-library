import type { SmartAlbumRootKind } from "@emk/shared-contracts";
import {
  showAlbumsView,
  showDocumentsPage,
  showInsightsPage,
  showPrimarySection,
  toggleSidebarSectionFold,
  unfoldSidebarSection,
  type AlbumsView,
} from "../lib/navigation-state";
import type { DesktopStore } from "../stores/desktop-store";
import type {
  ExpandedSidebarSectionId,
  InsightsSidebarSubSection,
  PrimarySidebarSectionId,
} from "../types/app-types";
import type { NavigationDestination, UpdateNavigation } from "../types/navigation-types";
import type { MainPaneActions } from "./main-pane-actions";

export interface NavigationActions {
  openFolders: () => void;
  openAlbums: () => void;
  openPeople: () => void;
  openSettings: () => void;
  openAlbumList: () => void;
  openAlbumCreation: () => void;
  openAlbum: (albumId: string) => void;
  openSmartAlbum: (rootKind: SmartAlbumRootKind) => void;
  openInvoicesReceipts: () => void;
  openFolderAnalysisStatus: () => void;
  openWronglyRotatedImages: () => void;
  openDuplicateFiles: () => Promise<void>;
  openDestination: (destination: NavigationDestination) => void;
  /** Header click of the current sidebar. Goes away with it. */
  toggleSidebarSection: (sectionId: string) => void;
}

export function createNavigationActions(deps: {
  store: DesktopStore;
  update: UpdateNavigation;
  mainPane: MainPaneActions;
}): NavigationActions {
  const { store, update, mainPane } = deps;

  /** Belongs to the current sidebar and goes away with it, together with its calls. */
  const revealSidebarSection = (section: ExpandedSidebarSectionId): void => {
    update((state) => unfoldSidebarSection(state, section));
    if (store.getState().sidebarCollapsed) store.getState().setSidebarCollapsed(false);
  };

  const openPrimarySection = (section: PrimarySidebarSectionId): void =>
    update((state) => showPrimarySection(state, section));

  const openAlbumsView = (view: AlbumsView, albumId: string | null): void => {
    update((state) => showAlbumsView(state, view));
    revealSidebarSection("albums");
    store.getState().selectAlbum(albumId);
  };

  /** Returns the folder to open directly: with exactly one library there is no hub to pick it in. */
  const openInsightsPage = (page: InsightsSidebarSubSection): string | null => {
    const { libraryRoots } = store.getState();
    const isOnlyRoot = libraryRoots.length === 1;
    update((state) => showInsightsPage(state, page, !isOnlyRoot));
    revealSidebarSection("insights");
    return isOnlyRoot ? libraryRoots[0].trim() || null : null;
  };

  const actions: NavigationActions = {
    openFolders: () => openPrimarySection("folders"),
    openAlbums: () => openPrimarySection("albums"),
    openPeople: () => openPrimarySection("people"),
    openSettings: () => openPrimarySection("settings"),
    openAlbumList: () => openAlbumsView({ mode: "list" }, null),
    openAlbumCreation: () => openAlbumsView({ mode: "create" }, null),
    openAlbum: (albumId) => openAlbumsView({ mode: "detail" }, albumId),
    openSmartAlbum: (rootKind) => openAlbumsView({ mode: "smart", rootKind }, null),
    openInvoicesReceipts() {
      update((state) => showDocumentsPage(state, "invoices-receipts"));
      revealSidebarSection("documents");
    },
    openFolderAnalysisStatus() {
      const root = openInsightsPage("folder-analysis-status");
      if (root) mainPane.openInsightsDashboard(root);
    },
    openWronglyRotatedImages() {
      const folderPath = openInsightsPage("wrongly-rotated-images");
      if (folderPath) mainPane.openRotationReview({ folderPath, includeSubfolders: true, fromInsights: true });
    },
    async openDuplicateFiles() {
      const folderPath = openInsightsPage("duplicate-files");
      if (folderPath) await mainPane.checkDuplicateFiles({ folderPath, recursive: true, fromInsights: true });
    },
    openDestination(destination) {
      switch (destination.id) {
        case "folders":
          return actions.openFolders();
        case "albums":
          return actions.openAlbums();
        case "people":
          return actions.openPeople();
        case "settings":
          return actions.openSettings();
        case "smart-album":
          return actions.openSmartAlbum(destination.rootKind);
        case "invoices-receipts":
          return actions.openInvoicesReceipts();
        case "folder-analysis-status":
          return actions.openFolderAnalysisStatus();
        case "wrongly-rotated-images":
          return actions.openWronglyRotatedImages();
        case "duplicate-files":
          return void actions.openDuplicateFiles();
      }
    },
    toggleSidebarSection(sectionId) {
      const collapsed = store.getState().sidebarCollapsed;
      switch (sectionId) {
        case "documents":
        case "insights":
          break;
        case "folders":
        case "albums":
        case "people":
        case "settings":
          openPrimarySection(sectionId);
          break;
        default:
          return;
      }
      if (!collapsed) {
        update((state) => toggleSidebarSectionFold(state, sectionId));
      } else if (sectionId === "people" || sectionId === "settings") {
        update((state) => unfoldSidebarSection(state, null));
      } else {
        revealSidebarSection(sectionId);
      }
    },
  };
  return actions;
}
