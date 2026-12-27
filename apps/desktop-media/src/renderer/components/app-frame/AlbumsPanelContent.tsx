import type { ReactElement } from "react";
import { useAppPanelItemSelect } from "@emk/app-nav";
import type { SmartAlbumRootKind } from "@emk/shared-contracts";
import type { NavigationActions } from "../../actions/navigation-actions";
import { DesktopSidebarAlbumsSection } from "../DesktopSidebarAlbumsSection";

/** The album groups below "Albums". */
export function AlbumsPanelContent({
  active,
  albumListOpen,
  smartAlbumKind,
  actions,
}: {
  /** Albums is the open page. Otherwise no album is marked. */
  active: boolean;
  /** The page with all albums is open, not an album or a smart album. */
  albumListOpen: boolean;
  /** The open smart album. */
  smartAlbumKind: SmartAlbumRootKind | null;
  actions: NavigationActions;
}): ReactElement {
  const onItemSelect = useAppPanelItemSelect();

  return (
    <div className="px-2">
      <DesktopSidebarAlbumsSection
        showSelection={active}
        albumListOpen={albumListOpen}
        highlightedSmartAlbumKind={smartAlbumKind}
        onAlbumSelected={(albumId) => {
          actions.openAlbum(albumId);
          onItemSelect();
        }}
        onSmartAlbumSelected={(rootKind) => {
          actions.openSmartAlbum(rootKind);
          onItemSelect();
        }}
        onShowAlbumList={() => {
          actions.openAlbumList();
          onItemSelect();
        }}
      />
    </div>
  );
}
