import { describe, expect, it } from "vitest";
import type { NavigationDestination } from "../types/navigation-types";
import { currentDestination, navigationPath, parseNavigationPath } from "./navigation-path";

const DESTINATION_PATHS: ReadonlyArray<[string, NavigationDestination]> = [
  ["/folders", { id: "folders" }],
  ["/albums", { id: "albums" }],
  ["/people", { id: "people" }],
  ["/settings", { id: "settings" }],
  ["/albums/smart/country-year-area", { id: "smart-album", rootKind: "country-year-area" }],
  ["/albums/smart/country-area-city", { id: "smart-album", rootKind: "country-area-city" }],
  ["/albums/smart/ai-countries", { id: "smart-album", rootKind: "ai-countries" }],
  ["/albums/smart/best-of-year", { id: "smart-album", rootKind: "best-of-year" }],
  ["/albums/smart/best-of-person-people", { id: "smart-album", rootKind: "best-of-person-people" }],
  ["/albums/smart/best-of-people-group", { id: "smart-album", rootKind: "best-of-people-group" }],
  ["/documents/invoices-receipts", { id: "invoices-receipts" }],
  ["/insights/folder-analysis-status", { id: "folder-analysis-status" }],
  ["/insights/wrongly-rotated-images", { id: "wrongly-rotated-images" }],
  ["/insights/duplicate-files", { id: "duplicate-files" }],
];

describe("navigationPath and parseNavigationPath", () => {
  it.each(DESTINATION_PATHS)("%s is the path of its destination, both ways", (path, destination) => {
    expect(navigationPath(destination)).toBe(path);
    expect(parseNavigationPath(path)).toEqual(destination);
  });

  it.each(DESTINATION_PATHS)("%s is accepted with a trailing slash", (path, destination) => {
    expect(parseNavigationPath(`${path}/`)).toEqual(destination);
  });

  it.each([
    "",
    "/",
    "/albums/smart/unknown",
    "/insights",
    "/documents",
    "/folders/x",
    "/albums/smart/constructor",
  ])("returns null for %j", (path) => {
    expect(parseNavigationPath(path)).toBeNull();
  });
});

describe("currentDestination", () => {
  const base: Parameters<typeof currentDestination>[0] = {
    primarySection: "folders",
    documentsSubSection: null,
    insightsSubSection: null,
    albumWorkspaceMode: "list",
    smartAlbumRootKind: "best-of-year",
  };

  it.each(["folders", "albums", "people", "settings"] as const)(
    "returns the main section %s",
    (primarySection) => {
      expect(currentDestination({ ...base, primarySection })).toEqual({ id: primarySection });
    },
  );

  it("returns the Documents page before the main section", () => {
    expect(
      currentDestination({
        ...base,
        primarySection: "albums",
        albumWorkspaceMode: "smart",
        documentsSubSection: "invoices-receipts",
      }),
    ).toEqual({ id: "invoices-receipts" });
  });

  it.each(["folder-analysis-status", "wrongly-rotated-images", "duplicate-files"] as const)(
    "returns the Insights page %s before the main section",
    (insightsSubSection) => {
      expect(
        currentDestination({
          ...base,
          primarySection: "albums",
          albumWorkspaceMode: "smart",
          insightsSubSection,
        }),
      ).toEqual({ id: insightsSubSection });
    },
  );

  it("returns the smart album only while Albums is active", () => {
    const smart = { ...base, albumWorkspaceMode: "smart" } as const;
    expect(currentDestination({ ...smart, primarySection: "albums" })).toEqual({
      id: "smart-album",
      rootKind: "best-of-year",
    });
    expect(currentDestination({ ...smart, primarySection: "people" })).toEqual({ id: "people" });
  });

  it.each(["list", "create", "detail"] as const)(
    "returns Albums for the album mode %s",
    (albumWorkspaceMode) => {
      expect(
        currentDestination({ ...base, primarySection: "albums", albumWorkspaceMode }),
      ).toEqual({ id: "albums" });
    },
  );
});
