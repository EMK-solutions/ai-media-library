import type { SetStateAction } from "react";
import type { SmartAlbumRootKind } from "@emk/shared-contracts";
import type {
  DocumentsSidebarSubSection,
  ExpandedSidebarSectionId,
  InsightsSidebarSubSection,
  PrimarySidebarSectionId,
} from "../types/app-types";
import type { DesktopNavigationState } from "../types/navigation-types";

export type AlbumsView =
  | { mode: "list" | "create" | "detail" }
  | { mode: "smart"; rootKind: SmartAlbumRootKind };

/** The fields that opening another page resets. */
const CLOSED_VIEWS = {
  documentsSubSection: null,
  insightsSubSection: null,
  insightsHubOpen: false,
  mainPaneViewMode: "media",
  rotationReviewScope: null,
  folderAiSummaryPathOverride: null,
  dashboardOpenedFromInsights: false,
  rotationReviewOpenedFromInsights: false,
  duplicateScanLaunchedFromInsights: false,
  similarImagesSession: null,
  similarImagesPage: 0,
  duplicateFilesSession: null,
  duplicateFilesPage: 0,
} as const satisfies Partial<DesktopNavigationState>;

export const INITIAL_NAVIGATION_STATE: DesktopNavigationState = {
  ...CLOSED_VIEWS,
  primarySection: "folders",
  expandedSidebarSection: "folders",
  mainPaneReturnTarget: "media",
  albumWorkspaceMode: "list",
  albumSearchControlsOpen: false,
  smartAlbumRootKind: "country-year-area",
  yearAreaSubView: "month-area",
};

/** Same object when no field changes: React skips a render only then. */
export function changeNavigation(
  state: DesktopNavigationState,
  changes: Partial<DesktopNavigationState>,
): DesktopNavigationState {
  const keys = Object.keys(changes) as Array<keyof DesktopNavigationState>;
  return keys.every((key) => Object.is(state[key], changes[key])) ? state : { ...state, ...changes };
}

/** Leaves the return target, the album fields, the active and the unfolded section alone. */
export function closeAllViews(state: DesktopNavigationState): DesktopNavigationState {
  return changeNavigation(state, CLOSED_VIEWS);
}

export function showPrimarySection(
  state: DesktopNavigationState,
  section: PrimarySidebarSectionId,
): DesktopNavigationState {
  const comesToAlbums = section === "albums" && state.primarySection !== "albums";
  return changeNavigation(state, {
    ...CLOSED_VIEWS,
    primarySection: section,
    albumSearchControlsOpen: comesToAlbums ? false : state.albumSearchControlsOpen,
  });
}

/** Create and detail leave the search controls as they are, also when coming from another section. */
export function showAlbumsView(state: DesktopNavigationState, view: AlbumsView): DesktopNavigationState {
  const changes: Partial<DesktopNavigationState> = {
    ...CLOSED_VIEWS,
    primarySection: "albums",
    albumWorkspaceMode: view.mode,
  };
  if (view.mode === "list") changes.albumSearchControlsOpen = true;
  if (view.mode === "smart") {
    changes.albumSearchControlsOpen = false;
    changes.smartAlbumRootKind = view.rootKind;
  }
  return changeNavigation(state, changes);
}

/** The active main section stays, so it shows again when the page closes. */
export function showDocumentsPage(
  state: DesktopNavigationState,
  page: DocumentsSidebarSubSection,
): DesktopNavigationState {
  return changeNavigation(state, { ...CLOSED_VIEWS, documentsSubSection: page });
}

/** The active main section stays, as for a Documents page. */
export function showInsightsPage(
  state: DesktopNavigationState,
  page: InsightsSidebarSubSection,
  hubOpen: boolean,
): DesktopNavigationState {
  return changeNavigation(state, {
    ...CLOSED_VIEWS,
    insightsSubSection: page,
    insightsHubOpen: hubOpen,
  });
}

export function unfoldSidebarSection(
  state: DesktopNavigationState,
  section: ExpandedSidebarSectionId | null,
): DesktopNavigationState {
  return changeNavigation(state, { expandedSidebarSection: section });
}

export function toggleSidebarSectionFold(
  state: DesktopNavigationState,
  section: ExpandedSidebarSectionId,
): DesktopNavigationState {
  return unfoldSidebarSection(state, state.expandedSidebarSection === section ? null : section);
}

/** Unfolds the section of the open Documents or Insights page. */
export function unfoldActiveSidebarSection(state: DesktopNavigationState): DesktopNavigationState {
  if (state.documentsSubSection !== null) return unfoldSidebarSection(state, "documents");
  if (state.insightsSubSection !== null) return unfoldSidebarSection(state, "insights");
  return state;
}

/** For setters that take a value or a function, like those of `useState`. */
export function withNavigationField<K extends keyof DesktopNavigationState>(
  state: DesktopNavigationState,
  key: K,
  next: SetStateAction<DesktopNavigationState[K]>,
): DesktopNavigationState {
  const previous = state[key];
  const value = typeof next === "function" ? next(previous) : next;
  return Object.is(value, previous) ? state : { ...state, [key]: value };
}
