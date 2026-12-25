import { useEffect } from "react";
import {
  readRecentAlbumIds,
  recentAlbumsStorageKey,
  writeRecentAlbumIds,
} from "../lib/recent-albums-storage";
import type { DesktopStore } from "../stores/desktop-store";

/** null when it is unknown. Then nothing is stored, so no other library's list is overwritten. */
async function getOpenLibraryId(): Promise<string | null> {
  try {
    return await window.desktopApi.libraryProfiles.getOpenLibraryId();
  } catch {
    return null;
  }
}

/** Loads the recent albums of the open library and saves them on every change. */
export function useRecentAlbumsPersistence(store: DesktopStore): void {
  useEffect(() => {
    let unmounted = false;
    let unsubscribe: (() => void) | undefined;

    void getOpenLibraryId().then((libraryId) => {
      if (unmounted || libraryId === null) return;
      const key = recentAlbumsStorageKey(libraryId);
      const storedIds = readRecentAlbumIds(key);
      // Subscribe first, so that an album opened during the wait is saved too.
      unsubscribe = store.subscribe((state, previous) => {
        if (state.recentAlbumIds !== previous.recentAlbumIds) {
          writeRecentAlbumIds(key, state.recentAlbumIds);
        }
      });
      const { recentAlbumIds, setRecentAlbumIds } = store.getState();
      setRecentAlbumIds([...recentAlbumIds, ...storedIds]);
    });

    return () => {
      unmounted = true;
      unsubscribe?.();
    };
  }, [store]);
}
