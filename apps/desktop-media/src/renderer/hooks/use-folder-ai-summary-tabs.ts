import { useEffect, useRef, useState } from "react";
import { useDesktopStore, useDesktopStoreApi } from "../stores/desktop-store";
import type { ClosedFolderDashboard, SubfolderDetailTab, SummaryTab } from "../types/folder-ai-summary-types";

export interface FolderAiSummaryTabs {
  activeTab: SummaryTab;
  setActiveTab: (tab: SummaryTab) => void;
  subfolderDetailTab: SubfolderDetailTab;
  setSubfolderDetailTab: (tab: SubfolderDetailTab) => void;
}

/**
 * The open tabs of the dashboard. A dashboard starts on Summary. Settings closes the dashboard, so
 * after a change of the layout there, the same folder opens again on the tab that was open before.
 */
export function useFolderAiSummaryTabs(folderPath: string): FolderAiSummaryTabs {
  const store = useDesktopStoreApi();
  const layout = useDesktopStore((state) => state.folderScanningSettings.folderDashboardLayout);
  const [resumed] = useState(() => {
    const closed = store.getState().closedFolderDashboard;
    return closed && closed.folderPath === folderPath && closed.layout !== layout ? closed : null;
  });
  const [activeTab, setActiveTab] = useState<SummaryTab>(resumed?.activeTab ?? "summary");
  const [subfolderDetailTab, setSubfolderDetailTab] = useState<SubfolderDetailTab>(
    resumed?.subfolderDetailTab ?? "pipelines",
  );
  const [renderedFolderPath, setRenderedFolderPath] = useState(folderPath);
  if (renderedFolderPath !== folderPath) {
    setRenderedFolderPath(folderPath);
    setSubfolderDetailTab("pipelines");
  }

  const openRef = useRef<ClosedFolderDashboard | null>(null);
  useEffect(() => {
    openRef.current = { folderPath, layout, activeTab, subfolderDetailTab };
  }, [folderPath, layout, activeTab, subfolderDetailTab]);
  useEffect(
    () => () => {
      if (openRef.current) store.getState().setClosedFolderDashboard(openRef.current);
    },
    [store],
  );

  return { activeTab, setActiveTab, subfolderDetailTab, setSubfolderDetailTab };
}
