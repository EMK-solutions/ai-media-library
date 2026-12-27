import type { InsightsSidebarSubSection } from "../types/app-types";
import type { DuplicateFilesSession } from "../types/duplicate-files-session";
import type { DesktopNavigationState } from "../types/navigation-types";
import { folderDisplayName } from "./library-root-labels";
import { SMART_ALBUM_HINT, SMART_ALBUM_TITLES } from "./smart-album-titles";
import { UI_TEXT } from "./ui-text";

export interface PageTitle {
  title: string;
  tooltip: string;
}

interface PageTitleContext {
  selectedFolder: string | null;
  albumTitle: string | null;
}

const INSIGHTS_TITLES: Record<InsightsSidebarSubSection, string> = {
  "duplicate-files": UI_TEXT.insightsDuplicateFilesNav,
  "ratings-to-review": UI_TEXT.insightsRatingReviewNav,
  "folder-analysis-status": UI_TEXT.insightsFolderAnalysisStatusNav,
  "wrongly-rotated-images": UI_TEXT.insightsWronglyRotatedImagesNav,
};

/** The tooltip repeats the title, so that a cut-off title can be read. */
const plain = (title: string): PageTitle => ({ title, tooltip: title });

function duplicatesTitle(session: DuplicateFilesSession): PageTitle {
  const { folderPath, recursive } = session.kind === "ready" ? session.payload : session;
  const subfolders = recursive ? " (with subfolders)" : "";
  return { title: `Duplicate files: ${folderDisplayName(folderPath)}${subfolders}`, tooltip: folderPath };
}

function albumsTitle(navigation: DesktopNavigationState, albumTitle: string | null): PageTitle {
  if (navigation.albumWorkspaceMode === "smart") {
    return { title: SMART_ALBUM_TITLES[navigation.smartAlbumRootKind], tooltip: SMART_ALBUM_HINT };
  }
  return plain((navigation.albumWorkspaceMode === "detail" && albumTitle) || UI_TEXT.sectionAlbums);
}

function folderTitle(selectedFolder: string | null): PageTitle {
  if (!selectedFolder) return plain(UI_TEXT.sectionFolders);
  return { title: folderDisplayName(selectedFolder), tooltip: selectedFolder };
}

/**
 * The one title of the open page, for the top bar. It checks the views in exactly the order of
 * `DesktopAppMain`, so change both files together.
 */
export function readPageTitle(
  navigation: DesktopNavigationState,
  { selectedFolder, albumTitle }: PageTitleContext,
): PageTitle {
  if (navigation.duplicateFilesSession) return duplicatesTitle(navigation.duplicateFilesSession);
  if (navigation.similarImagesSession) {
    return { title: "Similar images", tooltip: navigation.similarImagesSession.sourcePath };
  }
  if (navigation.insightsHubOpen && navigation.insightsSubSection) {
    return plain(INSIGHTS_TITLES[navigation.insightsSubSection]);
  }
  if (navigation.mainPaneViewMode === "imageEditSuggestions") {
    const scope = navigation.rotationReviewScope;
    if (scope) {
      return {
        title: `${UI_TEXT.insightsWronglyRotatedImagesNav}: ${folderDisplayName(scope.folderPath)}`,
        tooltip: scope.folderPath,
      };
    }
    return { title: UI_TEXT.imageEditSuggestions, tooltip: selectedFolder ?? UI_TEXT.imageEditSuggestions };
  }
  if (navigation.mainPaneViewMode === "folderAiSummary") {
    const path = navigation.folderAiSummaryPathOverride ?? selectedFolder;
    return path ? { title: `Folder analysis: ${folderDisplayName(path)}`, tooltip: path } : folderTitle(selectedFolder);
  }
  if (navigation.documentsSubSection === "invoices-receipts") return plain(UI_TEXT.documentsInvoicesReceiptsNav);
  if (navigation.primarySection === "albums") return albumsTitle(navigation, albumTitle);
  if (navigation.primarySection === "people") return plain(UI_TEXT.sectionPeople);
  if (navigation.primarySection === "settings") return plain(UI_TEXT.sectionSettings);
  return folderTitle(selectedFolder);
}
