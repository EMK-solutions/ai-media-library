import { describe, expect, it, vi } from "vitest";
import { INITIAL_NAVIGATION_STATE } from "../lib/navigation-state";
import type { DesktopNavigationState, NavigationTransition } from "../types/navigation-types";
import { createFolderNavigationActions, type FolderNavigationActions } from "./folder-navigation-actions";

const FOLDER = "C:\\Photos\\2024";

/** Each handler records the navigation state at the moment it is called. */
function setup(initial: Partial<DesktopNavigationState>): {
  actions: FolderNavigationActions;
  getState: () => DesktopNavigationState;
  handleSelectFolder: ReturnType<typeof vi.fn<(folderPath: string) => Promise<void>>>;
  handleOpenFolderAiSummary: ReturnType<typeof vi.fn<(folderPath: string) => void>>;
  statesAtCall: DesktopNavigationState[];
} {
  let state: DesktopNavigationState = { ...INITIAL_NAVIGATION_STATE, ...initial };
  const statesAtCall: DesktopNavigationState[] = [];
  const update = (transition: NavigationTransition): void => {
    state = transition(state);
  };
  const handleSelectFolder = vi.fn(async (_folderPath: string): Promise<void> => {
    statesAtCall.push(state);
  });
  const handleOpenFolderAiSummary = vi.fn((_folderPath: string): void => {
    statesAtCall.push(state);
  });
  const actions = createFolderNavigationActions({
    update,
    folderTree: { handleSelectFolder, handleOpenFolderAiSummary },
  });
  return { actions, getState: () => state, handleSelectFolder, handleOpenFolderAiSummary, statesAtCall };
}

const VIEWS_ON_TOP = {
  duplicateFilesSession: {
    kind: "scanning",
    bundleId: "bundle-1",
    jobId: "job-1",
    folderPath: FOLDER,
    recursive: true,
  },
  duplicateFilesPage: 2,
  similarImagesSession: { sourcePath: `${FOLDER}\\a.jpg`, minSimilarity: 0.9 },
  similarImagesPage: 3,
  folderAiSummaryPathOverride: "C:\\Photos",
  dashboardOpenedFromInsights: true,
} as const satisfies Partial<DesktopNavigationState>;

describe("openFolder", () => {
  it("R16: closes everything and makes Folders active before the folder loads", async () => {
    const { actions, getState, handleSelectFolder, statesAtCall } = setup({
      ...VIEWS_ON_TOP,
      primarySection: "people",
      expandedSidebarSection: "people",
      documentsSubSection: "invoices-receipts",
      insightsSubSection: "duplicate-files",
      insightsHubOpen: true,
      mainPaneViewMode: "folderAiSummary",
    });

    await actions.openFolder(FOLDER);

    const closed = { ...INITIAL_NAVIGATION_STATE, expandedSidebarSection: "people" };
    expect(statesAtCall).toEqual([closed]);
    expect(getState()).toEqual(closed);
    expect(handleSelectFolder.mock.calls).toEqual([[FOLDER]]);
  });

  it("R16: resolves only after the folder handler", async () => {
    const { actions, handleSelectFolder } = setup({});
    let finishLoad = (): void => undefined;
    handleSelectFolder.mockReturnValue(new Promise<void>((resolve) => (finishLoad = resolve)));
    const done = vi.fn();

    const opened = actions.openFolder(FOLDER).then(done);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(done).not.toHaveBeenCalled();

    finishLoad();
    await opened;
    expect(done).toHaveBeenCalledOnce();
  });
});

describe("openFolderDashboard", () => {
  it.each([
    ["the Documents page", { documentsSubSection: "invoices-receipts" }],
    ["an Insights page", { insightsSubSection: "folder-analysis-status" }],
    ["an Insights hub", { insightsSubSection: "duplicate-files", insightsHubOpen: true }],
  ] as const)("R17: leaves %s and duplicates open, and closes similar images", (_page, page) => {
    const before: DesktopNavigationState = {
      ...INITIAL_NAVIGATION_STATE,
      ...VIEWS_ON_TOP,
      ...page,
      primarySection: "people",
    };
    const { actions, getState, handleOpenFolderAiSummary, handleSelectFolder, statesAtCall } = setup(before);

    actions.openFolderDashboard(FOLDER);

    const prepared = {
      ...before,
      similarImagesSession: null,
      similarImagesPage: 0,
      folderAiSummaryPathOverride: null,
      dashboardOpenedFromInsights: false,
    };
    expect(statesAtCall).toEqual([prepared]);
    expect(getState()).toEqual(prepared);
    expect(handleOpenFolderAiSummary.mock.calls).toEqual([[FOLDER]]);
    expect(handleSelectFolder).not.toHaveBeenCalled();
  });
});
