import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INITIAL_NAVIGATION_STATE, closeAllViews } from "../lib/navigation-state";
import type { DesktopNavigationState, NavigationTransition } from "../types/navigation-types";
import { enqueueFolderDuplicateScan } from "./duplicate-files-actions";
import { createMainPaneActions, type MainPaneActions } from "./main-pane-actions";

vi.mock("./duplicate-files-actions", () => ({ enqueueFolderDuplicateScan: vi.fn() }));

type ScanResponse = Awaited<ReturnType<typeof enqueueFolderDuplicateScan>>;

const FOLDER = "C:\\Photos";
const ACCEPTED: ScanResponse = { ok: true, bundleId: "bundle-1", jobId: "job-1" };
const SCAN = { kind: "scanning", bundleId: "bundle-1", jobId: "job-1", folderPath: FOLDER, recursive: true } as const;
const enqueue = vi.mocked(enqueueFolderDuplicateScan);
const logToMain = vi.fn();

function setup(initial: Partial<DesktopNavigationState> = {}): {
  actions: MainPaneActions;
  update: (transition: NavigationTransition) => void;
  getState: () => DesktopNavigationState;
  onDuplicateScanStarted: ReturnType<typeof vi.fn<() => void>>;
} {
  let state: DesktopNavigationState = { ...INITIAL_NAVIGATION_STATE, ...initial };
  const update = (transition: NavigationTransition): void => {
    state = transition(state);
  };
  const onDuplicateScanStarted = vi.fn<() => void>();
  const actions = createMainPaneActions({ update, onDuplicateScanStarted });
  return { actions, update, getState: () => state, onDuplicateScanStarted };
}

/** A scan request that stays pending until `respond` is called. */
function holdScanRequest(): (response: ScanResponse) => void {
  let respond: (response: ScanResponse) => void = () => undefined;
  enqueue.mockReturnValue(new Promise((resolve) => (respond = resolve)));
  return (response) => respond(response);
}

beforeEach(() => {
  enqueue.mockReset().mockResolvedValue(ACCEPTED);
  logToMain.mockReset();
  vi.stubGlobal("window", { desktopApi: { _logToMain: logToMain } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a folder picked in an Insights hub", () => {
  it("R13: Duplicate files closes the hub and starts a recursive scan", async () => {
    const { actions, getState } = setup({ insightsSubSection: "duplicate-files", insightsHubOpen: true });
    const scan = actions.checkDuplicateFiles({ folderPath: FOLDER, recursive: true, fromInsights: true });
    expect(getState().insightsHubOpen).toBe(false);
    await scan;
    expect(enqueue.mock.calls).toEqual([[{ folderPath: FOLDER, recursive: true }]]);
    expect(getState().duplicateFilesSession).toEqual(SCAN);
  });

  it("R13: Folder analysis closes the hub, and closing the dashboard opens it again", () => {
    const { actions, getState } = setup({ insightsSubSection: "folder-analysis-status", insightsHubOpen: true });
    actions.openInsightsDashboard(FOLDER);
    expect(getState()).toMatchObject({
      insightsHubOpen: false,
      folderAiSummaryPathOverride: FOLDER,
      mainPaneViewMode: "folderAiSummary",
    });
    actions.closeDashboard();
    expect(getState()).toMatchObject({ insightsHubOpen: true, mainPaneViewMode: "media" });
  });

  it("R13: Wrongly rotated images closes the hub, and closing the review opens it again", () => {
    const { actions, getState } = setup({ insightsSubSection: "wrongly-rotated-images", insightsHubOpen: true });
    actions.openRotationReview({ folderPath: FOLDER, includeSubfolders: true, fromInsights: true });
    expect(getState()).toMatchObject({
      insightsHubOpen: false,
      rotationReviewScope: { folderPath: FOLDER, includeSubfolders: true },
      mainPaneViewMode: "imageEditSuggestions",
    });
    actions.closeMainPaneView();
    expect(getState()).toMatchObject({ insightsHubOpen: true, mainPaneViewMode: "media" });
  });
});

describe("rotation review and image edit suggestions", () => {
  it("R20: both return to the dashboard they were opened from, without a hub", () => {
    const { actions, getState } = setup({ mainPaneViewMode: "folderAiSummary" });
    const before = getState();
    actions.openRotationReview({ folderPath: FOLDER, includeSubfolders: false, fromInsights: false });
    expect(getState().rotationReviewScope).toEqual({ folderPath: FOLDER, includeSubfolders: false });
    actions.openImageEditSuggestions();
    expect(getState()).toMatchObject({ rotationReviewScope: null, mainPaneViewMode: "imageEditSuggestions" });
    actions.closeMainPaneView();
    expect(getState()).toEqual({ ...before, mainPaneReturnTarget: "folderAiSummary" });
  });
});

describe("checkDuplicateFiles", () => {
  it("R24: sets the mark before the request, and opens the view on page 0 after it", async () => {
    const respond = holdScanRequest();
    const { actions, getState, onDuplicateScanStarted } = setup({ duplicateFilesPage: 4 });

    const scan = actions.checkDuplicateFiles({ folderPath: FOLDER, recursive: true, fromInsights: true });
    expect(getState()).toMatchObject({ duplicateScanLaunchedFromInsights: true, duplicateFilesSession: null });
    expect(onDuplicateScanStarted).not.toHaveBeenCalled();

    respond(ACCEPTED);
    await scan;
    expect(getState()).toMatchObject({ duplicateFilesSession: SCAN, duplicateFilesPage: 0 });
    expect(onDuplicateScanStarted).toHaveBeenCalledOnce();
    expect(logToMain).not.toHaveBeenCalled();
  });

  it("R24: a scan from the tree clears the mark and keeps the choice about subfolders", async () => {
    const { actions, getState } = setup({ duplicateScanLaunchedFromInsights: true });
    await actions.checkDuplicateFiles({ folderPath: FOLDER, recursive: false, fromInsights: false });
    expect(enqueue).toHaveBeenCalledWith({ folderPath: FOLDER, recursive: false });
    expect(getState()).toMatchObject({
      duplicateScanLaunchedFromInsights: false,
      duplicateFilesSession: { ...SCAN, recursive: false },
    });
  });

  it("R24: logs a refused request and opens nothing", async () => {
    enqueue.mockResolvedValue({ ok: false, error: "already running" });
    const { actions, getState, onDuplicateScanStarted } = setup();
    await actions.checkDuplicateFiles({ folderPath: FOLDER, recursive: true, fromInsights: false });
    expect(logToMain.mock.calls).toEqual([["[duplicate-scan] already running"]]);
    expect(getState()).toEqual(INITIAL_NAVIGATION_STATE);
    expect(onDuplicateScanStarted).not.toHaveBeenCalled();
  });

  it("R25: the view still opens after another section was opened, and closing it shows no hub", async () => {
    const respond = holdScanRequest();
    const { actions, update, getState } = setup({ insightsSubSection: "duplicate-files", insightsHubOpen: true });

    const scan = actions.checkDuplicateFiles({ folderPath: FOLDER, recursive: true, fromInsights: true });
    update(closeAllViews);
    respond(ACCEPTED);
    await scan;
    expect(getState().duplicateFilesSession).toEqual(SCAN);

    actions.closeDuplicateFiles();
    expect(getState()).toEqual(INITIAL_NAVIGATION_STATE);
  });
});

describe("duplicate files view", () => {
  it("R27: closing a scan from Insights opens the hub again", async () => {
    const { actions, getState } = setup({ insightsSubSection: "duplicate-files" });
    await actions.checkDuplicateFiles({ folderPath: FOLDER, recursive: true, fromInsights: true });
    actions.closeDuplicateFiles();
    expect(getState()).toEqual({
      ...INITIAL_NAVIGATION_STATE,
      insightsSubSection: "duplicate-files",
      insightsHubOpen: true,
    });
  });

  it("R29: deleted files leave the shown result", () => {
    const file = { byteSize: 1, fileMtimeMs: null, photoTakenAt: null, photoTakenPrecision: null };
    const row = (id: string) => ({
      ...file,
      scopedPath: `${FOLDER}\\${id}.jpg`,
      mediaItemId: id,
      mediaKind: "image" as const,
      duplicates: [{ ...file, mediaItemId: `${id}-copy`, sourcePath: `C:\\Copies\\${id}.jpg` }],
    });
    const payload = {
      folderPath: FOLDER,
      recursive: true,
      rows: [row("a"), row("b")],
      skippedMissingContentHashCount: 0,
      skippedLargeFileCount: 0,
      skippedMissingOnDiskCount: 0,
    };
    const { actions, getState } = setup({ duplicateFilesSession: { kind: "ready", payload } });
    actions.removeDeletedDuplicates(["a-copy"]);
    expect(getState().duplicateFilesSession).toMatchObject({ kind: "ready", payload: { rows: [{ mediaItemId: "b" }] } });
  });
});

describe("similar images", () => {
  it("R30: closes everything, opens at 90%, and returns to the active section", () => {
    const { actions, getState } = setup({
      primarySection: "albums",
      albumWorkspaceMode: "detail",
      insightsSubSection: "duplicate-files",
      documentsSubSection: "invoices-receipts",
      duplicateFilesSession: SCAN,
      similarImagesPage: 2,
    });
    const below = closeAllViews(getState());

    actions.findSimilarImages(`${FOLDER}\\a.jpg`);
    const session = { sourcePath: `${FOLDER}\\a.jpg`, minSimilarity: 0.9 };
    expect(getState()).toEqual({ ...below, similarImagesSession: session });

    actions.changeSimilarImagesMinSimilarity(0.8);
    expect(getState()).toEqual({ ...below, similarImagesSession: { ...session, minSimilarity: 0.8 } });

    actions.closeSimilarImages();
    expect(getState()).toEqual(below);
  });
});
