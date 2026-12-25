import type { FolderDashboardLayout } from "../../shared/folder-dashboard-layout";
import type { FolderAiPipelineKind } from "../../shared/ipc";

export type SummaryPipelineKind = "semantic" | "face" | "photo" | "rotation" | "speech" | "speech-index";

export interface FailedListContext {
  folderPath: string;
  pipeline: FolderAiPipelineKind;
  recursive: boolean;
  folderLabel: string;
}

export type SummaryTab = "summary" | "face" | "speech" | "ai" | "geo";
export type SubfolderDetailTab = "pipelines" | "quick";

/** The tabs of the dashboard that was closed last, and the layout it had. */
export interface ClosedFolderDashboard {
  folderPath: string;
  layout: FolderDashboardLayout;
  activeTab: SummaryTab;
  subfolderDetailTab: SubfolderDetailTab;
}
