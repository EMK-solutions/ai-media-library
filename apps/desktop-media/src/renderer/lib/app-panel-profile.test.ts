import { describe, expect, it, vi } from "vitest";
import type { AppPanelDestination, AppPanelProfile } from "@emk/app-nav";
import type { NavigationDestination } from "../types/navigation-types";
import { buildAppPanelProfile, SETTINGS_DESTINATION } from "./app-panel-profile";
import { parseNavigationPath } from "./navigation-path";

function build(hasLibraryFolders = true) {
  const onAddLibraryFolder = vi.fn();
  const onCreateAlbum = vi.fn();
  const profile = buildAppPanelProfile({
    hasLibraryFolders,
    foldersContent: "tree",
    albumsContent: "albums",
    onAddLibraryFolder,
    onCreateAlbum,
  });
  return { profile, onAddLibraryFolder, onCreateAlbum };
}

const entries = (profile: AppPanelProfile): AppPanelDestination[] =>
  profile.sections.flatMap((section) => section.destinations);
const find = (profile: AppPanelProfile, id: string): AppPanelDestination =>
  entries(profile).find((destination) => destination.id === id)!;

/** A record, so that a new page does not compile until it is added here. */
const PAGES: Record<Exclude<NavigationDestination["id"], "smart-album">, true> = {
  folders: true,
  albums: true,
  people: true,
  settings: true,
  "invoices-receipts": true,
  "folder-analysis-status": true,
  "wrongly-rotated-images": true,
  "duplicate-files": true,
  "ratings-to-review": true,
};

describe("buildAppPanelProfile", () => {
  it("has the sections and entries in order, all unfolded", () => {
    const { sections } = build().profile;
    expect(sections.map((section) => [section.label, section.destinations.map(({ label }) => label)])).toEqual([
      ["Library", ["Folders", "Albums", "People"]],
      ["Documents", ["Invoices & Receipts"]],
      ["Insights", ["Folder analysis status", "Wrongly rotated images", "Duplicate files", "Ratings to review"]],
    ]);
    expect(sections.every((section) => section.defaultExpanded)).toBe(true);
  });

  it("has every page of the app once, with its path and an icon", () => {
    const all = [...entries(build().profile), SETTINGS_DESTINATION];
    expect(all.map(({ id }) => id).sort()).toEqual(Object.keys(PAGES).sort());
    for (const destination of all) {
      expect(parseNavigationPath(destination.href)).toEqual({ id: destination.id });
      expect(destination.icon).toBeDefined();
    }
  });

  it("offers a library folder in the row only when there is one already", () => {
    const { profile, onAddLibraryFolder } = build();
    expect(find(profile, "folders").trailingAction?.label).toBe("Add library folder");
    find(profile, "folders").trailingAction?.invoke();
    expect(onAddLibraryFolder).toHaveBeenCalledOnce();
    expect(find(build(false).profile, "folders").trailingAction).toBeUndefined();
  });

  it("creates an album from the row of Albums", () => {
    const { profile, onCreateAlbum } = build();
    expect(find(profile, "albums").trailingAction?.label).toBe("Create album");
    find(profile, "albums").trailingAction?.invoke();
    expect(onCreateAlbum).toHaveBeenCalledOnce();
  });

  it("starts with the folders unfolded and the albums folded", () => {
    const { profile } = build();
    expect(find(profile, "folders").content).toEqual({ body: "tree", defaultExpanded: true });
    expect(find(profile, "albums").content).toEqual({ body: "albums", defaultExpanded: false });
  });
});
