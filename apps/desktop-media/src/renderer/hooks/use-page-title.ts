import { readPageTitle, type PageTitle } from "../lib/page-title";
import { useDesktopStore } from "../stores/desktop-store";
import type { DesktopNavigationState } from "../types/navigation-types";

/** Calculated while rendering and kept in no state, so a page never sends its title to the frame. */
export function usePageTitle(navigation: DesktopNavigationState): PageTitle {
  const selectedFolder = useDesktopStore((state) => state.selectedFolder);
  const albumTitle = useDesktopStore(
    (state) => state.albums.find((album) => album.id === state.selectedAlbumId)?.title ?? null,
  );
  return readPageTitle(navigation, { selectedFolder, albumTitle });
}
