import { useMemo, useState, type ReactElement, type ReactNode } from "react";
import { AppShell } from "@emk/app-nav";
import type { NavigationActions } from "../../actions/navigation-actions";
import type { DesktopPipelineHandlers } from "../../hooks/use-desktop-pipeline-handlers";
import { useHeaderTitleTooltip } from "../../hooks/use-header-title-tooltip";
import { usePageTitle } from "../../hooks/use-page-title";
import { buildAppPanelProfile } from "../../lib/app-panel-profile";
import { currentDestination, navigationPath } from "../../lib/navigation-path";
import { UI_TEXT } from "../../lib/ui-text";
import { useDesktopStore, useDesktopStoreApi } from "../../stores/desktop-store";
import type { DesktopNavigationState } from "../../types/navigation-types";
import { AlbumsPanelContent } from "./AlbumsPanelContent";
import { createAppPanelLink } from "./app-panel-link";
import { AppPanelFooter } from "./AppPanelFooter";
import { FoldersPanelContent, type FolderPanelActions } from "./FoldersPanelContent";
import { PanelSheetGuard } from "./PanelSheetGuard";

interface DesktopAppFrameProps {
  navigation: DesktopNavigationState;
  navigationActions: NavigationActions;
  folderActions: FolderPanelActions;
  pipeline: DesktopPipelineHandlers;
  /** Dialogs that the panel can open. */
  panelDialogs?: ReactNode;
  /** The page. */
  children: ReactNode;
}

const BRAND = { label: UI_TEXT.appName, href: navigationPath({ id: "folders" }), inApp: true };

/** The navigation panel with the page beside it. */
export function DesktopAppFrame(props: DesktopAppFrameProps): ReactElement {
  // The panel reads its stored layout only once, when it mounts.
  const settingsRead = useDesktopStore((state) => state.persistedSettingsHydrated || state.settingsReadFailed);
  return settingsRead ? <PanelWithPage {...props} /> : <div className="h-screen bg-background" />;
}

function PanelWithPage({
  navigation,
  navigationActions,
  folderActions,
  pipeline,
  panelDialogs,
  children,
}: DesktopAppFrameProps): ReactElement {
  const store = useDesktopStoreApi();
  const [initialPreferences] = useState(() => store.getState().navigationPanel);
  const [sheetOpen, setSheetOpen] = useState(false);
  const setNavigationPanel = useDesktopStore((state) => state.setNavigationPanel);
  const hasLibraryFolders = useDesktopStore((state) => state.libraryRoots.length > 0);
  const { openDestination } = navigationActions;
  const Link = useMemo(() => createAppPanelLink(openDestination), [openDestination]);
  const destination = currentDestination(navigation);
  const smartAlbumKind = destination.id === "smart-album" ? destination.rootKind : null;

  const { title, tooltip } = usePageTitle(navigation);
  useHeaderTitleTooltip(tooltip);

  const profile = buildAppPanelProfile({
    hasLibraryFolders,
    foldersContent: (
      <FoldersPanelContent active={destination.id === "folders"} actions={folderActions} pipeline={pipeline} />
    ),
    albumsContent: (
      <AlbumsPanelContent
        active={destination.id === "albums" || smartAlbumKind !== null}
        albumListOpen={destination.id === "albums" && navigation.albumWorkspaceMode === "list"}
        smartAlbumKind={smartAlbumKind}
        actions={navigationActions}
      />
    ),
    onAddLibraryFolder: () => void folderActions.addLibraryFolder(),
    onCreateAlbum: navigationActions.openAlbumCreation,
  });

  return (
    <>
      <AppShell
        storagePrefix="ai-media-library"
        initialPreferences={initialPreferences}
        writePreferences={setNavigationPanel}
        panelWidth="20rem"
        fullWidthPage
        pageTitle={title}
        brand={BRAND}
        profile={profile}
        activePath={navigationPath(destination)}
        Link={Link}
        sidebarFooter={
          <AppPanelFooter settingsActive={destination.id === "settings"} onOpenSettings={navigationActions.openSettings} />
        }
      >
        <PanelSheetGuard onSheetOpenChange={setSheetOpen} />
        {children}
      </AppShell>
      {sheetOpen ? null : panelDialogs}
    </>
  );
}
