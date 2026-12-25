import type { ReactElement } from "react";
import { useFolderAiSummaryViewModel, type FolderAiSummaryViewOptions } from "../hooks/use-folder-ai-summary-view-model";
import { useDesktopStore } from "../stores/desktop-store";
import { ClassicFolderAiSummary } from "./folder-ai-summary-classic/ClassicFolderAiSummary";
import { CompactFolderAiSummary } from "./folder-ai-summary/CompactFolderAiSummary";
import { SummaryViewDialogs } from "./folder-ai-summary/SummaryViewDialogs";

/**
 * AI analysis dashboard of a folder. The data, jobs and open tab live here, above the two layouts,
 * so a change of "Dashboard layout" in Settings only draws them in another way.
 */
export function DesktopFolderAiSummaryView(props: FolderAiSummaryViewOptions): ReactElement {
  const { model, dialogs } = useFolderAiSummaryViewModel(props);
  const layout = useDesktopStore((state) => state.folderScanningSettings.folderDashboardLayout);
  return (
    <>
      {layout === "classic" ? <ClassicFolderAiSummary model={model} /> : <CompactFolderAiSummary model={model} />}
      <SummaryViewDialogs {...dialogs} />
    </>
  );
}
