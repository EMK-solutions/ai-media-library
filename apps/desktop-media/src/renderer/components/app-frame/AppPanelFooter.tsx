import type { ReactElement } from "react";
import { NavItem } from "@emk/app-nav";
import { SidebarMenu } from "@emk/app-nav/ui/sidebar";
import { SETTINGS_DESTINATION } from "../../lib/app-panel-profile";
import { LibrarySwitcher } from "../library-profiles/LibrarySwitcher";

/** Always at the bottom of the panel: a row, and a column in icons only. */
export function AppPanelFooter({
  settingsActive,
  onOpenSettings,
}: {
  settingsActive: boolean;
  onOpenSettings: () => void;
}): ReactElement {
  return (
    <>
      <nav aria-label="App" className="min-w-0 flex-1 group-data-[collapsible=icon]:flex-none">
        <SidebarMenu>
          <NavItem destination={SETTINGS_DESTINATION} active={settingsActive} />
        </SidebarMenu>
      </nav>
      <LibrarySwitcher placement="footer" collapsed={false} onOpenSettings={onOpenSettings} />
    </>
  );
}
