import { DEFAULT_LIBRARY_PROFILE_ID } from "../../shared/library-profiles";

/** The default library keeps this key, so existing users keep their recent albums. */
const DEFAULT_LIBRARY_STORAGE_KEY = "desktop-media.recentAlbumIds.v1";

export function recentAlbumsStorageKey(libraryId: string): string {
  return libraryId === DEFAULT_LIBRARY_PROFILE_ID
    ? DEFAULT_LIBRARY_STORAGE_KEY
    : `${DEFAULT_LIBRARY_STORAGE_KEY}.${libraryId}`;
}

/** Returns an empty list for a missing or damaged value. */
export function readRecentAlbumIds(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Never throws: losing recent albums must not break the app. */
export function writeRecentAlbumIds(key: string, ids: readonly string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Storage is full or not available.
  }
}
