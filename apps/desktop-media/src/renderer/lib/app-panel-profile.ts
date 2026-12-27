import type { ReactNode } from "react";
import type { AppPanelDestination, AppPanelIcon, AppPanelProfile } from "@emk/app-nav";
import { ChartColumn, Copy, FileText, FolderOpen, Images, Plus, RotateCw, Settings, Star, Users } from "lucide-react";
import type { NavigationDestination } from "../types/navigation-types";
import { navigationPath } from "./navigation-path";
import { UI_TEXT } from "./ui-text";

type FixedDestination = Exclude<NavigationDestination, { id: "smart-album" }>;

/** The id in the panel is the id of the page. */
function entry(
  id: FixedDestination["id"],
  label: string,
  icon: AppPanelIcon,
  extra?: Pick<AppPanelDestination, "content" | "trailingAction">,
): AppPanelDestination {
  return { id, label, icon, href: navigationPath({ id }), ...extra };
}

/** Not in a section, because every section draws a heading. It stands at the bottom of the panel. */
export const SETTINGS_DESTINATION: AppPanelDestination = entry("settings", UI_TEXT.sectionSettings, Settings);

/** Sections and entries of the navigation panel. */
export function buildAppPanelProfile(input: {
  hasLibraryFolders: boolean;
  foldersContent: ReactNode;
  albumsContent: ReactNode;
  onAddLibraryFolder: () => void;
  onCreateAlbum: () => void;
}): AppPanelProfile {
  return {
    id: "ai-media-library",
    label: UI_TEXT.appName,
    sections: [
      {
        id: "library",
        label: UI_TEXT.sectionLibrary,
        defaultExpanded: true,
        destinations: [
          entry("folders", UI_TEXT.sectionFolders, FolderOpen, {
            content: { body: input.foldersContent, defaultExpanded: true },
            // Without a library folder, the content shows a button for it.
            trailingAction: input.hasLibraryFolders
              ? { id: "add-library-folder", label: UI_TEXT.addLibrary, icon: Plus, invoke: input.onAddLibraryFolder }
              : undefined,
          }),
          entry("albums", UI_TEXT.sectionAlbums, Images, {
            content: { body: input.albumsContent, defaultExpanded: false },
            trailingAction: { id: "create-album", label: UI_TEXT.createAlbum, icon: Plus, invoke: input.onCreateAlbum },
          }),
          entry("people", UI_TEXT.sectionPeople, Users),
        ],
      },
      {
        id: "documents",
        label: UI_TEXT.sectionDocuments,
        defaultExpanded: true,
        destinations: [entry("invoices-receipts", UI_TEXT.documentsInvoicesReceiptsNav, FileText)],
      },
      {
        id: "insights",
        label: UI_TEXT.sectionInsights,
        defaultExpanded: true,
        destinations: [
          entry("folder-analysis-status", UI_TEXT.insightsFolderAnalysisStatusNav, ChartColumn),
          entry("wrongly-rotated-images", UI_TEXT.insightsWronglyRotatedImagesNav, RotateCw),
          entry("duplicate-files", UI_TEXT.insightsDuplicateFilesNav, Copy),
          entry("ratings-to-review", UI_TEXT.insightsRatingReviewNav, Star),
        ],
      },
    ],
  };
}
