import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentDestination } from "../lib/navigation-path";
import { INITIAL_NAVIGATION_STATE } from "../lib/navigation-state";
import { createDesktopStore, type DesktopStore, type DesktopStoreState } from "../stores/desktop-store";
import type {
  DesktopNavigationState,
  NavigationDestination,
  NavigationTransition,
} from "../types/navigation-types";
import { enqueueFolderDuplicateScan } from "./duplicate-files-actions";
import { createMainPaneActions } from "./main-pane-actions";
import { createNavigationActions, type NavigationActions } from "./navigation-actions";

vi.mock("./duplicate-files-actions", () => ({ enqueueFolderDuplicateScan: vi.fn() }));

const ROOT = "C:\\Photos";
const enqueue = vi.mocked(enqueueFolderDuplicateScan);

function setup(
  initial: Partial<DesktopNavigationState> = {},
  storeState: Partial<DesktopStoreState> = {},
): { actions: NavigationActions; store: DesktopStore; getState: () => DesktopNavigationState } {
  let state: DesktopNavigationState = { ...INITIAL_NAVIGATION_STATE, ...initial };
  const update = (transition: NavigationTransition): void => {
    state = transition(state);
  };
  const store = createDesktopStore();
  store.setState(storeState);
  const mainPane = createMainPaneActions({ update, onDuplicateScanStarted: () => undefined });
  return { actions: createNavigationActions({ store, update, mainPane }), store, getState: () => state };
}

/** Views that every opened page closes. */
const VIEWS_OPEN = {
  mainPaneViewMode: "folderAiSummary",
  folderAiSummaryPathOverride: "C:\\Old",
  dashboardOpenedFromInsights: true,
  rotationReviewOpenedFromInsights: true,
  duplicateScanLaunchedFromInsights: true,
  similarImagesSession: { sourcePath: "C:\\Old\\a.jpg", minSimilarity: 0.9 },
  similarImagesPage: 2,
  duplicateFilesSession: { kind: "scanning", bundleId: "old", jobId: null, folderPath: "C:\\Old", recursive: true },
  duplicateFilesPage: 3,
} as const satisfies Partial<DesktopNavigationState>;

beforeEach(() => {
  enqueue.mockReset().mockResolvedValue({ ok: true, bundleId: "bundle-1", jobId: "job-1" });
  vi.stubGlobal("window", { desktopApi: { _logToMain: vi.fn() } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Documents and Insights pages", () => {
  it("R10: Invoices & Receipts closes everything and keeps the main section", () => {
    const { actions, getState } = setup({ ...VIEWS_OPEN, insightsSubSection: "duplicate-files", primarySection: "people" });
    actions.openInvoicesReceipts();
    expect(getState()).toEqual({
      ...INITIAL_NAVIGATION_STATE,
      primarySection: "people",
      documentsSubSection: "invoices-receipts",
    });
  });

  const PAGES = [
    ["folder-analysis-status", "openFolderAnalysisStatus"],
    ["wrongly-rotated-images", "openWronglyRotatedImages"],
    ["duplicate-files", "openDuplicateFiles"],
  ] as const;

  describe.each(PAGES)("%s", (page, action) => {
    const PAGE_OPEN: DesktopNavigationState = {
      ...INITIAL_NAVIGATION_STATE,
      primarySection: "people",
      insightsSubSection: page,
    };
    const BEFORE = { ...VIEWS_OPEN, documentsSubSection: "invoices-receipts", primarySection: "people" } as const;

    it.each([
      ["no library", []],
      ["several libraries", [ROOT, "D:\\More"]],
    ])("R11, R12: opens the hub with %s and keeps the main section", async (_case, libraryRoots) => {
      const { actions, getState } = setup(BEFORE, { libraryRoots });
      await actions[action]();
      expect(getState()).toEqual({ ...PAGE_OPEN, insightsHubOpen: true });
      expect(enqueue).not.toHaveBeenCalled();
    });

    it("R12: opens no hub and no view when the only library is blank", async () => {
      const { actions, getState } = setup(BEFORE, { libraryRoots: ["  "] });
      await actions[action]();
      expect(getState()).toEqual(PAGE_OPEN);
      expect(enqueue).not.toHaveBeenCalled();
    });

    it("R12: opens the view of the only library, with its path trimmed", async () => {
      const { actions, getState } = setup(BEFORE, { libraryRoots: [` ${ROOT} `] });
      await actions[action]();
      const views: Record<typeof page, Partial<DesktopNavigationState>> = {
        "folder-analysis-status": {
          mainPaneViewMode: "folderAiSummary",
          folderAiSummaryPathOverride: ROOT,
          dashboardOpenedFromInsights: true,
        },
        "wrongly-rotated-images": {
          mainPaneViewMode: "imageEditSuggestions",
          rotationReviewScope: { folderPath: ROOT, includeSubfolders: true },
          rotationReviewOpenedFromInsights: true,
        },
        "duplicate-files": {
          duplicateFilesSession: {
            kind: "scanning",
            bundleId: "bundle-1",
            jobId: "job-1",
            folderPath: ROOT,
            recursive: true,
          },
          duplicateScanLaunchedFromInsights: true,
        },
      };
      expect(getState()).toEqual({ ...PAGE_OPEN, ...views[page] });
    });
  });

  it("opens the ratings to review at once, also with one library folder", () => {
    const { actions, getState } = setup({}, { libraryRoots: [ROOT] });
    actions.openDestination({ id: "ratings-to-review" });
    expect(getState()).toMatchObject({ insightsSubSection: "ratings-to-review", insightsHubOpen: true });
  });

  it("R12: the page of Duplicate files is active while the scan request is pending", () => {
    enqueue.mockReturnValue(new Promise(() => undefined));
    const { actions, getState } = setup({}, { libraryRoots: [ROOT] });
    void actions.openDuplicateFiles();
    expect(enqueue.mock.calls).toEqual([[{ folderPath: ROOT, recursive: true }]]);
    expect(getState().insightsSubSection).toBe("duplicate-files");
  });

  it("R21: the way back from the rotation review is media, also with a dashboard open before", () => {
    const { actions, getState } = setup(
      { mainPaneViewMode: "folderAiSummary", mainPaneReturnTarget: "folderAiSummary" },
      { libraryRoots: [ROOT] },
    );
    actions.openWronglyRotatedImages();
    expect(getState()).toMatchObject({ mainPaneViewMode: "imageEditSuggestions", mainPaneReturnTarget: "media" });
  });
});

describe("Albums pages", () => {
  it.each([true, false])("R14: each page sets its mode and album, with search controls open: %s", (searchOpen) => {
    const cases: Array<[(actions: NavigationActions) => void, Partial<DesktopNavigationState>, string | null]> = [
      [(a) => a.openAlbumList(), { albumWorkspaceMode: "list", albumSearchControlsOpen: true }, null],
      [(a) => a.openAlbumCreation(), { albumWorkspaceMode: "create", albumSearchControlsOpen: searchOpen }, null],
      [(a) => a.openAlbum("new"), { albumWorkspaceMode: "detail", albumSearchControlsOpen: searchOpen }, "new"],
      [
        (a) => a.openSmartAlbum("best-of-year"),
        { albumWorkspaceMode: "smart", smartAlbumRootKind: "best-of-year", albumSearchControlsOpen: false },
        null,
      ],
    ];
    for (const [open, expected, albumId] of cases) {
      const { actions, store, getState } = setup(
        { ...VIEWS_OPEN, documentsSubSection: "invoices-receipts", albumSearchControlsOpen: searchOpen },
        { selectedAlbumId: "old" },
      );
      open(actions);
      expect(getState()).toEqual({ ...INITIAL_NAVIGATION_STATE, primarySection: "albums", ...expected });
      expect(store.getState().selectedAlbumId).toBe(albumId);
    }
  });

  it("R15: openAlbumList twice gives the same result", () => {
    const { actions, store, getState } = setup(VIEWS_OPEN, { selectedAlbumId: "old" });
    actions.openAlbumList();
    const [once, storeOnce] = [getState(), store.getState()];
    actions.openAlbumList();
    expect(getState()).toBe(once);
    expect(store.getState()).toEqual(storeOnce);
  });
});

describe("main sections", () => {
  it.each(["openFolders", "openAlbums", "openPeople", "openSettings"] as const)(
    "R2: %s closes everything",
    (action) => {
      const { actions, getState } = setup(VIEWS_OPEN);
      actions[action]();
      expect(getState()).toEqual({
        ...INITIAL_NAVIGATION_STATE,
        primarySection: action.slice("open".length).toLowerCase(),
      });
    },
  );
});

describe("openDestination", () => {
  const DESTINATIONS: NavigationDestination[] = [
    { id: "folders" },
    { id: "albums" },
    { id: "people" },
    { id: "settings" },
    { id: "smart-album", rootKind: "best-of-people-group" },
    { id: "invoices-receipts" },
    { id: "folder-analysis-status" },
    { id: "wrongly-rotated-images" },
    { id: "duplicate-files" },
  ];

  it.each(DESTINATIONS)("reaches $id", (destination) => {
    const start = destination.id === "folders" ? "people" : "folders";
    const { actions, getState } = setup({ primarySection: start });
    actions.openDestination(destination);
    expect(currentDestination(getState())).toEqual(destination);
  });
});
