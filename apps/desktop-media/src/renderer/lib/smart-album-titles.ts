import type { SmartAlbumRootKind } from "@emk/shared-contracts";

/** The names of the smart albums, in the panel and as the title of their page. */
export const SMART_ALBUM_TITLES: Record<SmartAlbumRootKind, string> = {
  "country-year-area": "Country > Year > Area",
  "country-area-city": "Country > Area > City",
  "ai-countries": "AI countries",
  "best-of-year": "Best of Year",
  "best-of-person-people": "Best of Person / People",
  "best-of-people-group": "Best of People group",
};

export const SMART_ALBUM_HINT = "Smart albums generated from dates, places, ratings, and AI metadata.";
