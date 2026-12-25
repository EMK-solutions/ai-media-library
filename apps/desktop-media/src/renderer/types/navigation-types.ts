import type { SmartAlbumRootKind, SmartAlbumYearAreaSubView } from "@emk/shared-contracts";
import type { SimilarImagesSession } from "../components/similar-images/desktop-similar-images-workspace";
import type {
  AlbumWorkspaceMode,
  DocumentsSidebarSubSection,
  ExpandedSidebarSectionId,
  InsightsSidebarSubSection,
  MainPaneViewMode,
  PrimarySidebarSectionId,
  RotationReviewScope,
} from "./app-types";
import type { DuplicateFilesSession } from "./duplicate-files-session";

/** Which view is open in the main pane, and how to get back from it. */
export interface DesktopNavigationState {
  primarySection: PrimarySidebarSectionId;
  /** Unfolded section of the current sidebar. Goes away with it. */
  expandedSidebarSection: ExpandedSidebarSectionId | null;
  documentsSubSection: DocumentsSidebarSubSection | null;
  insightsSubSection: InsightsSidebarSubSection | null;
  /** The page of `insightsSubSection` that asks for a library folder. */
  insightsHubOpen: boolean;
  mainPaneViewMode: MainPaneViewMode;
  mainPaneReturnTarget: MainPaneViewMode;
  rotationReviewScope: RotationReviewScope | null;
  folderAiSummaryPathOverride: string | null;
  dashboardOpenedFromInsights: boolean;
  rotationReviewOpenedFromInsights: boolean;
  duplicateScanLaunchedFromInsights: boolean;
  albumWorkspaceMode: AlbumWorkspaceMode;
  albumSearchControlsOpen: boolean;
  smartAlbumRootKind: SmartAlbumRootKind;
  yearAreaSubView: SmartAlbumYearAreaSubView;
  similarImagesSession: SimilarImagesSession | null;
  similarImagesPage: number;
  duplicateFilesSession: DuplicateFilesSession | null;
  duplicateFilesPage: number;
}

export type NavigationTransition = (state: DesktopNavigationState) => DesktopNavigationState;
export type UpdateNavigation = (transition: NavigationTransition) => void;

/** A page of the app that has a path. */
export type NavigationDestination =
  | { id: "folders" }
  | { id: "albums" }
  | { id: "people" }
  | { id: "settings" }
  | { id: "smart-album"; rootKind: SmartAlbumRootKind }
  | { id: DocumentsSidebarSubSection }
  | { id: InsightsSidebarSubSection };
