import { describe, expect, it } from "vitest";
import type { SmartAlbumRootKind } from "@emk/shared-contracts";
import type { DuplicateFilesSession } from "../types/duplicate-files-session";
import type { DesktopNavigationState } from "../types/navigation-types";
import { INITIAL_NAVIGATION_STATE } from "./navigation-state";
import { readPageTitle, type PageTitle } from "./page-title";
import { SMART_ALBUM_HINT } from "./smart-album-titles";

const FOLDER = "C:\\Media\\Photos";

function read(
  navigation: Partial<DesktopNavigationState> = {},
  { selectedFolder = null as string | null, albumTitle = null as string | null } = {},
): PageTitle {
  return readPageTitle({ ...INITIAL_NAVIGATION_STATE, ...navigation }, { selectedFolder, albumTitle });
}

const same = (title: string): PageTitle => ({ title, tooltip: title });

function scanning(folderPath: string, recursive: boolean): DuplicateFilesSession {
  return { kind: "scanning", bundleId: "bundle", jobId: null, folderPath, recursive };
}

function ready(folderPath: string, recursive: boolean): DuplicateFilesSession {
  return {
    kind: "ready",
    payload: {
      folderPath,
      recursive,
      rows: [],
      skippedMissingContentHashCount: 0,
      skippedLargeFileCount: 0,
      skippedMissingOnDiskCount: 0,
    },
  };
}

describe("readPageTitle", () => {
  it.each([
    ["scanning", scanning(FOLDER, false), "Duplicate files: Photos"],
    ["scanning with subfolders", scanning(FOLDER, true), "Duplicate files: Photos (with subfolders)"],
    ["ready", ready(FOLDER, false), "Duplicate files: Photos"],
    ["ready with subfolders", ready(FOLDER, true), "Duplicate files: Photos (with subfolders)"],
  ])("names the folder of the duplicates: %s", (_name, duplicateFilesSession, title) => {
    expect(read({ duplicateFilesSession })).toEqual({ title, tooltip: FOLDER });
  });

  it("shows the source file of similar images in the tooltip", () => {
    const similarImagesSession = { sourcePath: `${FOLDER}\\a.jpg`, minSimilarity: 0.8 };
    expect(read({ similarImagesSession })).toEqual({ title: "Similar images", tooltip: `${FOLDER}\\a.jpg` });
  });

  it.each([
    ["duplicate-files", "Duplicate files"],
    ["folder-analysis-status", "Folder analysis status"],
    ["wrongly-rotated-images", "Wrongly rotated images"],
  ] as const)("names the hub %s like its entry", (insightsSubSection, title) => {
    expect(read({ insightsSubSection, insightsHubOpen: true }, { selectedFolder: FOLDER })).toEqual(same(title));
  });

  it("names the folder of the rotation review, and not the selected one", () => {
    const rotationReviewScope = { folderPath: "/home/media/scans", includeSubfolders: true };
    expect(
      read({ mainPaneViewMode: "imageEditSuggestions", rotationReviewScope }, { selectedFolder: FOLDER }),
    ).toEqual({ title: "Wrongly rotated images: scans", tooltip: "/home/media/scans" });
  });

  it("shows the edit suggestions with and without a folder", () => {
    const view = { mainPaneViewMode: "imageEditSuggestions" } as const;
    expect(read(view, { selectedFolder: FOLDER })).toEqual({ title: "Image edit suggestions", tooltip: FOLDER });
    expect(read(view)).toEqual(same("Image edit suggestions"));
  });

  it("names the folder of the dashboard, an override before the selected one", () => {
    const view = { mainPaneViewMode: "folderAiSummary" } as const;
    expect(read(view, { selectedFolder: FOLDER })).toEqual({ title: "Folder analysis: Photos", tooltip: FOLDER });
    expect(read({ ...view, folderAiSummaryPathOverride: "D:\\Trips" }, { selectedFolder: FOLDER })).toEqual({
      title: "Folder analysis: Trips",
      tooltip: "D:\\Trips",
    });
  });

  it("falls through to the folder page for a dashboard without a path, as the page does", () => {
    expect(read({ mainPaneViewMode: "folderAiSummary" })).toEqual(same("Folders"));
    expect(read({ mainPaneViewMode: "folderAiSummary", primarySection: "albums" })).toEqual(same("Folders"));
  });

  it.each([
    [{ documentsSubSection: "invoices-receipts" }, "Invoices & Receipts"],
    [{ primarySection: "people" }, "People"],
    [{ primarySection: "settings" }, "Settings"],
    [{ primarySection: "albums", albumWorkspaceMode: "list" }, "Albums"],
    [{ primarySection: "albums", albumWorkspaceMode: "create" }, "Albums"],
  ] as const)("names the page of %j", (navigation, title) => {
    expect(read(navigation, { selectedFolder: FOLDER, albumTitle: "Summer" })).toEqual(same(title));
  });

  it("shows the title of an album, and the section for an unknown one", () => {
    const view = { primarySection: "albums", albumWorkspaceMode: "detail" } as const;
    expect(read(view, { albumTitle: "Summer" })).toEqual(same("Summer"));
    expect(read(view)).toEqual(same("Albums"));
  });

  it.each<[SmartAlbumRootKind, string]>([
    ["country-year-area", "Country > Year > Area"],
    ["country-area-city", "Country > Area > City"],
    ["ai-countries", "AI countries"],
    ["best-of-year", "Best of Year"],
    ["best-of-person-people", "Best of Person / People"],
    ["best-of-people-group", "Best of People group"],
  ])("names the smart album %s", (smartAlbumRootKind, title) => {
    expect(
      read({ primarySection: "albums", albumWorkspaceMode: "smart", smartAlbumRootKind }, { albumTitle: "Summer" }),
    ).toEqual({ title, tooltip: SMART_ALBUM_HINT });
  });

  it.each([
    ["C:\\Media\\Photos", "Photos"],
    ["C:\\Media\\Photos\\", "Photos"],
    ["/home/media/photos", "photos"],
    ["/home/media/photos/", "photos"],
    ["D:\\", "D:"],
    ["/", "/"],
  ])("shows the name of the folder %s and keeps its path in the tooltip", (selectedFolder, title) => {
    expect(read({}, { selectedFolder })).toEqual({ title, tooltip: selectedFolder });
  });

  it("shows the section without a folder", () => {
    expect(read()).toEqual(same("Folders"));
  });

  describe("order of the views", () => {
    const duplicateFilesSession = ready(FOLDER, false);
    const similarImagesSession = { sourcePath: "/a.jpg", minSimilarity: 0.8 };

    it("puts duplicates before similar images and an open hub", () => {
      expect(
        read({
          duplicateFilesSession,
          similarImagesSession,
          insightsSubSection: "duplicate-files",
          insightsHubOpen: true,
        }).title,
      ).toBe("Duplicate files: Photos");
    });

    it("puts similar images before a hub, and a hub before the dashboard", () => {
      const hub = { insightsSubSection: "folder-analysis-status", insightsHubOpen: true } as const;
      expect(read({ ...hub, similarImagesSession }).title).toBe("Similar images");
      expect(read({ ...hub, mainPaneViewMode: "folderAiSummary" }, { selectedFolder: FOLDER }).title).toBe(
        "Folder analysis status",
      );
    });

    it.each([
      ["folderAiSummary", "Folder analysis: Photos"],
      ["imageEditSuggestions", "Image edit suggestions"],
    ] as const)("puts %s before every open section", (mainPaneViewMode, title) => {
      for (const section of [
        { primarySection: "albums" },
        { primarySection: "people" },
        { primarySection: "settings" },
        { documentsSubSection: "invoices-receipts" },
      ] as const) {
        expect(read({ ...section, mainPaneViewMode }, { selectedFolder: FOLDER, albumTitle: "Summer" }).title).toBe(title);
      }
    });

    it("puts a document page before the section below it", () => {
      expect(read({ documentsSubSection: "invoices-receipts", primarySection: "albums" }).title).toBe("Invoices & Receipts");
    });
  });
});
