import { describe, expect, it } from "vitest";
import type { DesktopNavigationState } from "../types/navigation-types";
import {
  INITIAL_NAVIGATION_STATE,
  closeAllViews,
  showAlbumsView,
  showDocumentsPage,
  showInsightsPage,
  showPrimarySection,
  withNavigationField,
} from "./navigation-state";

/** Frozen, so that a transition that changes its input in place fails. */
function stateWith(changes: Partial<DesktopNavigationState> = {}): DesktopNavigationState {
  return Object.freeze({ ...INITIAL_NAVIGATION_STATE, ...changes });
}

const CLOSED: Partial<DesktopNavigationState> = {
  documentsSubSection: null,
  insightsSubSection: null,
  insightsHubOpen: false,
  mainPaneViewMode: "media",
  rotationReviewScope: null,
  folderAiSummaryPathOverride: null,
  dashboardOpenedFromInsights: false,
  rotationReviewOpenedFromInsights: false,
  duplicateScanLaunchedFromInsights: false,
  similarImagesSession: null,
  similarImagesPage: 0,
  duplicateFilesSession: null,
  duplicateFilesPage: 0,
};

/** Fields that "close everything" must not touch, each different from the start state. */
const KEPT: Partial<DesktopNavigationState> = {
  primarySection: "people",
  mainPaneReturnTarget: "folderAiSummary",
  albumWorkspaceMode: "smart",
  albumSearchControlsOpen: true,
  smartAlbumRootKind: "best-of-year",
  yearAreaSubView: "year-city",
};

const EVERYTHING_OPEN = stateWith({
  ...KEPT,
  documentsSubSection: "invoices-receipts",
  insightsSubSection: "duplicate-files",
  insightsHubOpen: true,
  mainPaneViewMode: "imageEditSuggestions",
  rotationReviewScope: Object.freeze({ folderPath: "/photos", includeSubfolders: true }),
  folderAiSummaryPathOverride: "/photos",
  dashboardOpenedFromInsights: true,
  rotationReviewOpenedFromInsights: true,
  duplicateScanLaunchedFromInsights: true,
  similarImagesSession: Object.freeze({ sourcePath: "/photos/a.jpg", minSimilarity: 0.9 }),
  similarImagesPage: 2,
  duplicateFilesSession: Object.freeze({
    kind: "scanning",
    bundleId: "bundle-1",
    jobId: "job-1",
    folderPath: "/photos",
    recursive: true,
  }),
  duplicateFilesPage: 3,
});

describe("INITIAL_NAVIGATION_STATE", () => {
  it("R1: starts on Folders with nothing else open", () => {
    expect(INITIAL_NAVIGATION_STATE).toEqual({
      ...CLOSED,
      primarySection: "folders",
      mainPaneReturnTarget: "media",
      albumWorkspaceMode: "list",
      albumSearchControlsOpen: false,
      smartAlbumRootKind: "country-year-area",
      yearAreaSubView: "month-area",
    });
  });
});

describe("closeAllViews", () => {
  it("closes every view and keeps the return target, album fields and active section", () => {
    expect(closeAllViews(EVERYTHING_OPEN)).toEqual({ ...KEPT, ...CLOSED });
  });

  it("also closes a dashboard", () => {
    expect(closeAllViews(stateWith({ mainPaneViewMode: "folderAiSummary" })).mainPaneViewMode).toBe("media");
  });

  it("returns the same object when nothing is open", () => {
    const state = stateWith(KEPT);
    expect(closeAllViews(state)).toBe(state);
  });
});

describe("showPrimarySection", () => {
  it.each(["folders", "people", "settings"] as const)(
    "R2: %s closes everything and becomes active",
    (section) => {
      expect(showPrimarySection(EVERYTHING_OPEN, section)).toEqual({
        ...KEPT,
        ...CLOSED,
        primarySection: section,
      });
    },
  );

  it("R2: returns the same object when the section shows already", () => {
    const state = stateWith();
    expect(showPrimarySection(state, "folders")).toBe(state);
  });

  it("R2, R3: Albums from another section keeps its mode and closes the search controls", () => {
    expect(showPrimarySection(EVERYTHING_OPEN, "albums")).toEqual({
      ...KEPT,
      ...CLOSED,
      primarySection: "albums",
      albumSearchControlsOpen: false,
    });
  });

  it("R3: Albums while already active keeps the search controls", () => {
    const state = stateWith({ primarySection: "albums", albumSearchControlsOpen: true });
    expect(showPrimarySection(state, "albums")).toBe(state);
  });

  it("R3: Albums below a Documents page counts as already active", () => {
    const state = stateWith({
      primarySection: "albums",
      albumSearchControlsOpen: true,
      documentsSubSection: "invoices-receipts",
    });
    expect(showPrimarySection(state, "albums")).toEqual({ ...state, documentsSubSection: null });
  });
});

describe("Documents and Insights pages", () => {
  it("R10: Invoices & Receipts closes everything and keeps the active main section", () => {
    const next = showDocumentsPage(EVERYTHING_OPEN, "invoices-receipts");
    expect(next).toEqual({ ...KEPT, ...CLOSED, documentsSubSection: "invoices-receipts" });
    expect(showDocumentsPage(Object.freeze(next), "invoices-receipts")).toBe(next);
  });

  it.each([
    ["folder-analysis-status", true],
    ["wrongly-rotated-images", true],
    ["duplicate-files", true],
    ["duplicate-files", false],
  ] as const)(
    "R11: %s with hub open %s closes everything else, and People stays the active main section",
    (page, hubOpen) => {
      const next = showInsightsPage(EVERYTHING_OPEN, page, hubOpen);
      expect(next).toEqual({
        ...KEPT,
        ...CLOSED,
        primarySection: "people",
        insightsSubSection: page,
        insightsHubOpen: hubOpen,
      });
      expect(showInsightsPage(Object.freeze(next), page, hubOpen)).toBe(next);
    },
  );
});

describe("showAlbumsView", () => {
  it.each([true, false])("R14: All albums opens the search controls (before: %s)", (before) => {
    const state = stateWith({ ...EVERYTHING_OPEN, albumSearchControlsOpen: before });
    expect(showAlbumsView(state, { mode: "list" })).toEqual({
      ...KEPT,
      ...CLOSED,
      primarySection: "albums",
      albumWorkspaceMode: "list",
      albumSearchControlsOpen: true,
    });
  });

  it.each([
    ["create", true],
    ["create", false],
    ["detail", true],
    ["detail", false],
  ] as const)("R14: %s leaves the search controls at %s, also from another section", (mode, before) => {
    const state = stateWith({ ...EVERYTHING_OPEN, albumSearchControlsOpen: before });
    expect(showAlbumsView(state, { mode })).toEqual({
      ...KEPT,
      ...CLOSED,
      primarySection: "albums",
      albumWorkspaceMode: mode,
      albumSearchControlsOpen: before,
    });
  });

  it("R14: a smart album sets its kind and closes the search controls", () => {
    const state = stateWith({ ...EVERYTHING_OPEN, albumWorkspaceMode: "list" });
    expect(showAlbumsView(state, { mode: "smart", rootKind: "ai-countries" })).toEqual({
      ...KEPT,
      ...CLOSED,
      primarySection: "albums",
      albumWorkspaceMode: "smart",
      smartAlbumRootKind: "ai-countries",
      albumSearchControlsOpen: false,
    });
  });
});

describe("withNavigationField", () => {
  it("sets a value", () => {
    const state = stateWith();
    expect(withNavigationField(state, "duplicateFilesPage", 4)).toEqual({ ...state, duplicateFilesPage: 4 });
  });

  it("calls a function with the current value", () => {
    const state = stateWith({ similarImagesPage: 2 });
    expect(withNavigationField(state, "similarImagesPage", (page) => page + 1).similarImagesPage).toBe(3);
  });

  it("returns the same object for the same value", () => {
    const state = stateWith();
    expect(withNavigationField(state, "albumSearchControlsOpen", false)).toBe(state);
    expect(withNavigationField(state, "mainPaneViewMode", (mode) => mode)).toBe(state);
  });
});
