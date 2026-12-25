import type { ReactElement } from "react";
import { sanitizeFolderDashboardLayout } from "../../../shared/folder-dashboard-layout";
import { setFolderDashboardLayout } from "../../actions/folder-dashboard-actions";
import { UI_TEXT } from "../../lib/ui-text";
import { useDesktopStore, useDesktopStoreApi } from "../../stores/desktop-store";

/** Settings choice between the two looks of the folder dashboard. */
export function FolderDashboardLayoutSetting({ className }: { className: string }): ReactElement {
  const store = useDesktopStoreApi();
  const layout = useDesktopStore((state) => state.folderScanningSettings.folderDashboardLayout);
  return (
    <label className={className}>
      <span className="text-sm font-medium text-foreground">{UI_TEXT.folderDashboardLayoutTitle}</span>
      <select
        className="h-9 w-full max-w-lg rounded-md border border-input bg-background px-2 text-sm text-foreground"
        value={layout}
        onChange={(event) => setFolderDashboardLayout(store, sanitizeFolderDashboardLayout(event.target.value))}
      >
        <option value="compact">{UI_TEXT.folderDashboardLayoutCompact}</option>
        <option value="classic">{UI_TEXT.folderDashboardLayoutClassic}</option>
      </select>
      <p className="m-0 text-sm text-muted-foreground">{UI_TEXT.folderDashboardLayoutDescription}</p>
    </label>
  );
}
