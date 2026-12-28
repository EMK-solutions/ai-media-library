/** Top-level section that owns the main workspace (Documents and Insights pages open above it). */
export type PrimarySidebarSectionId = "folders" | "albums" | "people" | "settings";

/** Which Insights inner row is selected (highlights row; drives hub or direct actions). */
export type InsightsSidebarSubSection =
  | "folder-analysis-status"
  | "wrongly-rotated-images"
  | "duplicate-files"
  | "ratings-to-review";

/** Which Documents inner row is selected (drives main-pane workspace). */
export type DocumentsSidebarSubSection = "invoices-receipts";

export type MainPaneViewMode = "media" | "imageEditSuggestions" | "folderAiSummary";

export interface RotationReviewScope {
  folderPath: string;
  includeSubfolders: boolean;
}
export type AlbumWorkspaceMode = "list" | "create" | "detail" | "smart";
