import type { SmartAlbumRootKind } from "@emk/shared-contracts";
import type { DesktopNavigationState, NavigationDestination } from "../types/navigation-types";

type FixedDestinationId = Exclude<NavigationDestination["id"], "smart-album">;

const FIXED_PATHS: Record<FixedDestinationId, string> = {
  folders: "/folders",
  albums: "/albums",
  people: "/people",
  settings: "/settings",
  "invoices-receipts": "/documents/invoices-receipts",
  "folder-analysis-status": "/insights/folder-analysis-status",
  "wrongly-rotated-images": "/insights/wrongly-rotated-images",
  "duplicate-files": "/insights/duplicate-files",
  "ratings-to-review": "/insights/ratings-to-review",
};

/** A record, so that a new kind does not compile until it is added here. */
const SMART_ALBUM_KINDS: Record<SmartAlbumRootKind, true> = {
  "country-year-area": true,
  "country-area-city": true,
  "ai-countries": true,
  "best-of-year": true,
  "best-of-person-people": true,
  "best-of-people-group": true,
};

const ALL_DESTINATIONS: readonly NavigationDestination[] = [
  ...(Object.keys(FIXED_PATHS) as FixedDestinationId[]).map((id): NavigationDestination => ({ id })),
  ...(Object.keys(SMART_ALBUM_KINDS) as SmartAlbumRootKind[]).map(
    (rootKind): NavigationDestination => ({ id: "smart-album", rootKind }),
  ),
];

export function navigationPath(destination: NavigationDestination): string {
  return destination.id === "smart-album"
    ? `/albums/smart/${destination.rootKind}`
    : FIXED_PATHS[destination.id];
}

/** Null for a path that is not a page of the app. A trailing slash is accepted. */
export function parseNavigationPath(path: string): NavigationDestination | null {
  const wanted = path.endsWith("/") ? path.slice(0, -1) : path;
  return ALL_DESTINATIONS.find((destination) => navigationPath(destination) === wanted) ?? null;
}

/**
 * The page the state shows. A dashboard, rotation review, duplicates or similar images on top
 * of a page do not change it.
 */
export function currentDestination(
  state: Pick<
    DesktopNavigationState,
    | "primarySection"
    | "documentsSubSection"
    | "insightsSubSection"
    | "albumWorkspaceMode"
    | "smartAlbumRootKind"
  >,
): NavigationDestination {
  if (state.documentsSubSection !== null) return { id: state.documentsSubSection };
  if (state.insightsSubSection !== null) return { id: state.insightsSubSection };
  if (state.primarySection === "albums" && state.albumWorkspaceMode === "smart") {
    return { id: "smart-album", rootKind: state.smartAlbumRootKind };
  }
  return { id: state.primarySection };
}
