import { describe, expect, it } from "vitest";
import type { FolderDuplicateScanResultPayload, FolderDuplicateScanRow } from "../../shared/ipc";
import type { DuplicateFilesSession } from "../types/duplicate-files-session";
import type { DesktopNavigationState } from "../types/navigation-types";
import {
  applyDuplicateScanResult,
  changeSimilarImagesMinSimilarity,
  closeDashboard,
  closeDuplicateFiles,
  closeMainPaneView,
  closeSimilarImages,
  endDuplicateScan,
  markDuplicateScan,
  prepareFolderDashboard,
  removeDeletedDuplicates,
  showDuplicateScan,
  showImageEditSuggestions,
  showInsightsDashboard,
  showRotationReview,
  showSimilarImages,
} from "./navigation-main-pane";
import { INITIAL_NAVIGATION_STATE, withNavigationField } from "./navigation-state";

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) Object.values(Object.freeze(value)).forEach(deepFreeze);
  return value;
}

/** Frozen, so that a transition that changes its input in place fails. */
function stateWith(changes: Partial<DesktopNavigationState> = {}): DesktopNavigationState {
  return deepFreeze({ ...INITIAL_NAVIGATION_STATE, ...changes });
}

const SCOPE = { folderPath: "/photos", includeSubfolders: true };
const SIMILAR = { sourcePath: "/photos/a.jpg", minSimilarity: 0.9 };
const SCAN: Extract<DuplicateFilesSession, { kind: "scanning" }> = {
  kind: "scanning",
  bundleId: "bundle-1",
  jobId: "job-1",
  folderPath: "/photos",
  recursive: true,
};

function duplicateRow(id: string): FolderDuplicateScanRow {
  const file = { byteSize: 1, fileMtimeMs: null, photoTakenAt: null, photoTakenPrecision: null };
  return {
    ...file,
    scopedPath: `/photos/${id}.jpg`,
    mediaItemId: id,
    mediaKind: "image",
    duplicates: [{ ...file, mediaItemId: `${id}-copy`, sourcePath: `/copies/${id}.jpg` }],
  };
}
const RESULT: FolderDuplicateScanResultPayload = {
  folderPath: "/photos",
  recursive: true,
  rows: [duplicateRow("a"), duplicateRow("b")],
  skippedMissingContentHashCount: 0,
  skippedLargeFileCount: 0,
  skippedMissingOnDiskCount: 0,
};
const READY: DuplicateFilesSession = { kind: "ready", payload: RESULT };

describe("a folder picked in an Insights hub", () => {
  it("R13: Folder analysis closes the hub and opens the dashboard of the folder", () => {
    const hub = stateWith({ insightsSubSection: "folder-analysis-status", insightsHubOpen: true });
    expect(showInsightsDashboard(hub, "/photos")).toEqual({
      ...hub,
      insightsHubOpen: false,
      dashboardOpenedFromInsights: true,
      folderAiSummaryPathOverride: "/photos",
      mainPaneViewMode: "folderAiSummary",
    });
  });

  it("R13: Wrongly rotated images closes the hub and opens the review", () => {
    const hub = stateWith({ insightsSubSection: "wrongly-rotated-images", insightsHubOpen: true });
    expect(showRotationReview(hub, { scope: SCOPE, fromInsights: true })).toEqual({
      ...hub,
      insightsHubOpen: false,
      rotationReviewOpenedFromInsights: true,
      rotationReviewScope: SCOPE,
      mainPaneViewMode: "imageEditSuggestions",
    });
  });

  it("R13: Duplicate files closes the hub and marks the scan", () => {
    const hub = stateWith({ insightsSubSection: "duplicate-files", insightsHubOpen: true });
    expect(markDuplicateScan(hub, true)).toEqual({
      ...hub,
      insightsHubOpen: false,
      duplicateScanLaunchedFromInsights: true,
    });
  });
});

describe("dashboard", () => {
  it("R17: from the tree clears override and mark and closes similar images only", () => {
    const state = stateWith({
      documentsSubSection: "invoices-receipts",
      insightsSubSection: "folder-analysis-status",
      insightsHubOpen: true,
      mainPaneViewMode: "folderAiSummary",
      folderAiSummaryPathOverride: "/photos",
      dashboardOpenedFromInsights: true,
      similarImagesSession: SIMILAR,
      similarImagesPage: 2,
      duplicateFilesSession: SCAN,
      duplicateFilesPage: 3,
      duplicateScanLaunchedFromInsights: true,
    });
    expect(prepareFolderDashboard(state)).toEqual({
      ...state,
      folderAiSummaryPathOverride: null,
      dashboardOpenedFromInsights: false,
      similarImagesSession: null,
      similarImagesPage: 0,
    });
  });

  it("R18: leaving one from the tree shows photos and opens no hub", () => {
    const state = stateWith({
      insightsSubSection: "folder-analysis-status",
      mainPaneViewMode: "folderAiSummary",
    });
    expect(closeDashboard(state)).toEqual({ ...state, mainPaneViewMode: "media" });
  });

  it("R18: leaving one from Insights goes back to the Folder analysis hub", () => {
    const state = stateWith({
      primarySection: "people",
      insightsSubSection: "folder-analysis-status",
      mainPaneViewMode: "folderAiSummary",
      folderAiSummaryPathOverride: "/photos",
      dashboardOpenedFromInsights: true,
    });
    expect(closeDashboard(state)).toEqual({
      ...INITIAL_NAVIGATION_STATE,
      primarySection: "people",
      insightsSubSection: "folder-analysis-status",
      insightsHubOpen: true,
    });
  });
});

describe("rotation review and image edit suggestions", () => {
  it.each(["media", "folderAiSummary"] as const)("R19: both store %s as the way back", (mode) => {
    const state = stateWith({ mainPaneViewMode: mode, mainPaneReturnTarget: "imageEditSuggestions" });
    const opened = { mainPaneViewMode: "imageEditSuggestions", mainPaneReturnTarget: mode };
    expect(showRotationReview(state, { scope: SCOPE, fromInsights: false })).toEqual({
      ...state,
      ...opened,
      rotationReviewScope: SCOPE,
    });
    expect(showImageEditSuggestions(state)).toEqual({ ...state, ...opened });
  });

  it("R19: opening one while the other is open keeps the way back", () => {
    const open = stateWith({
      mainPaneViewMode: "imageEditSuggestions",
      mainPaneReturnTarget: "folderAiSummary",
      rotationReviewScope: SCOPE,
      rotationReviewOpenedFromInsights: true,
    });
    // The suggestions keep the mark of the review, a new review sets its own.
    expect(showImageEditSuggestions(open)).toEqual({ ...open, rotationReviewScope: null });
    expect(showRotationReview(open, { scope: SCOPE, fromInsights: false })).toEqual({
      ...open,
      rotationReviewOpenedFromInsights: false,
    });
  });

  it("a review that is not from Insights leaves an open hub alone", () => {
    const hub = stateWith({ insightsSubSection: "wrongly-rotated-images", insightsHubOpen: true });
    expect(showRotationReview(hub, { scope: SCOPE, fromInsights: false }).insightsHubOpen).toBe(true);
  });

  it("R20: closing a review opened from photos shows photos", () => {
    const state = stateWith();
    const review = deepFreeze(showRotationReview(state, { scope: SCOPE, fromInsights: false }));
    expect(closeMainPaneView(review)).toEqual(state);
  });

  it("R20: closing a review opened from a dashboard shows it, with its folder and mark", () => {
    const dashboard = deepFreeze(
      showInsightsDashboard(stateWith({ insightsSubSection: "folder-analysis-status" }), "/photos"),
    );
    const review = deepFreeze(showRotationReview(dashboard, { scope: SCOPE, fromInsights: false }));
    expect(closeMainPaneView(review)).toEqual({ ...dashboard, mainPaneReturnTarget: "folderAiSummary" });
  });

  it("R20: closing a review opened from Insights shows the Wrongly rotated hub", () => {
    const hub = stateWith({ insightsSubSection: "wrongly-rotated-images", insightsHubOpen: true });
    const review = deepFreeze(showRotationReview(hub, { scope: SCOPE, fromInsights: true }));
    expect(closeMainPaneView(review)).toEqual(hub);
  });

  it("R22: the subfolder switch changes only the scope", () => {
    const review = deepFreeze(
      showRotationReview(stateWith({ mainPaneViewMode: "folderAiSummary" }), {
        scope: SCOPE,
        fromInsights: true,
      }),
    );
    const scope = { ...SCOPE, includeSubfolders: false };
    expect(withNavigationField(review, "rotationReviewScope", scope)).toEqual({
      ...review,
      rotationReviewScope: scope,
    });
  });
});

describe("duplicates", () => {
  it("R26: a scan from the tree closes nothing, and closing it shows the page again", () => {
    const page = stateWith({
      primarySection: "people",
      insightsSubSection: "folder-analysis-status",
      insightsHubOpen: true,
      mainPaneViewMode: "folderAiSummary",
      similarImagesSession: SIMILAR,
    });
    const scan = deepFreeze(showDuplicateScan(deepFreeze(markDuplicateScan(page, false)), SCAN));
    expect(scan).toEqual({ ...page, duplicateFilesSession: SCAN });
    expect(closeDuplicateFiles(scan)).toEqual(page);
  });

  it("R26: a scan from the tree clears the mark of an earlier one and opens on page 0", () => {
    const earlier = stateWith({ duplicateScanLaunchedFromInsights: true, duplicateFilesPage: 3 });
    const next = showDuplicateScan(deepFreeze(markDuplicateScan(earlier, false)), SCAN);
    expect(next).toMatchObject({ duplicateScanLaunchedFromInsights: false, duplicateFilesPage: 0 });
  });

  it("R27: closing without the mark opens no hub", () => {
    const state = stateWith({ duplicateFilesSession: READY, duplicateFilesPage: 3 });
    expect(closeDuplicateFiles(state)).toEqual(INITIAL_NAVIGATION_STATE);
  });

  it("R27: closing a scan from Insights shows the Duplicate files hub", () => {
    const state = stateWith({
      insightsSubSection: "duplicate-files",
      duplicateScanLaunchedFromInsights: true,
      duplicateFilesSession: READY,
      duplicateFilesPage: 3,
    });
    expect(closeDuplicateFiles(state)).toEqual({
      ...INITIAL_NAVIGATION_STATE,
      insightsSubSection: "duplicate-files",
      insightsHubOpen: true,
    });
  });

  const waiting = { duplicateFilesPage: 3, duplicateScanLaunchedFromInsights: true };
  const byJob = stateWith({ ...waiting, duplicateFilesSession: SCAN });
  const byBundle = stateWith({ ...waiting, duplicateFilesSession: { ...SCAN, jobId: null } });
  const shown = stateWith({ ...waiting, duplicateFilesSession: READY });
  const none = stateWith(waiting);

  it.each([
    ["job id", byJob, { jobId: "job-1", bundleId: "other" }],
    ["bundle id when the job id is unknown", byBundle, { jobId: "other", bundleId: "bundle-1" }],
  ])("R28: a job matching by %s fills or closes the view and keeps the mark", (_name, state, job) => {
    expect(applyDuplicateScanResult(state, { ...job, result: RESULT })).toEqual({
      ...state,
      duplicateFilesSession: READY,
      duplicateFilesPage: 0,
    });
    expect(endDuplicateScan(state, job)).toEqual({ ...state, duplicateFilesSession: null });
  });

  it.each([
    ["another job id", byJob, { jobId: "other", bundleId: "bundle-1" }],
    ["another bundle id", byBundle, { jobId: "job-1", bundleId: "other" }],
    ["a result already shown", shown, { jobId: "job-1", bundleId: "bundle-1" }],
    ["no session", none, { jobId: "job-1", bundleId: "bundle-1" }],
  ])("R28: with %s a result only resets the page, and an end changes nothing", (_name, state, job) => {
    const result = { ...RESULT, rows: [] };
    expect(applyDuplicateScanResult(state, { ...job, result })).toEqual({ ...state, duplicateFilesPage: 0 });
    expect(endDuplicateScan(state, job)).toBe(state);
  });

  it("R29: deleted files leave the shown result and the page stays", () => {
    expect(removeDeletedDuplicates(shown, ["a-copy"])).toEqual({
      ...shown,
      duplicateFilesSession: { kind: "ready", payload: { ...RESULT, rows: [duplicateRow("b")] } },
    });
  });

  it("R29: a waiting session, no session and files that are not shown change nothing", () => {
    expect(removeDeletedDuplicates(byJob, ["a"])).toBe(byJob);
    expect(removeDeletedDuplicates(none, ["a"])).toBe(none);
    expect(removeDeletedDuplicates(shown, [])).toBe(shown);
    expect(removeDeletedDuplicates(shown, ["unknown"])).toBe(shown);
  });
});

describe("similar images", () => {
  it("R30: closes everything, opens on page 0, and closing returns to the active main section", () => {
    const before = stateWith({
      primarySection: "albums",
      albumWorkspaceMode: "detail",
      insightsSubSection: "duplicate-files",
      insightsHubOpen: true,
      duplicateFilesSession: READY,
      similarImagesPage: 2,
    });
    const album = stateWith({ primarySection: "albums", albumWorkspaceMode: "detail" });
    const similar = deepFreeze(showSimilarImages(before, SIMILAR));
    expect(similar).toEqual({ ...album, similarImagesSession: SIMILAR });
    expect(closeSimilarImages(similar)).toEqual(album);
  });

  it("R30: another percentage resets the page", () => {
    const state = stateWith({ similarImagesSession: SIMILAR, similarImagesPage: 2 });
    expect(changeSimilarImagesMinSimilarity(state, 0.8)).toEqual({
      ...state,
      similarImagesSession: { ...SIMILAR, minSimilarity: 0.8 },
      similarImagesPage: 0,
    });
  });

  it("R30: without a session a percentage only resets the page", () => {
    const state = stateWith({ similarImagesPage: 2 });
    expect(changeSimilarImagesMinSimilarity(state, 0.8)).toEqual({ ...state, similarImagesPage: 0 });
  });
});

describe("transitions that change nothing", () => {
  it("return the same object", () => {
    const start = stateWith();
    for (const transition of [
      prepareFolderDashboard,
      closeDashboard,
      closeMainPaneView,
      closeDuplicateFiles,
      closeSimilarImages,
    ]) {
      expect(transition(start)).toBe(start);
    }
    expect(markDuplicateScan(start, false)).toBe(start);

    const dashboard = deepFreeze(showInsightsDashboard(start, "/photos"));
    expect(showInsightsDashboard(dashboard, "/photos")).toBe(dashboard);
    const similar = stateWith({ similarImagesSession: SIMILAR });
    expect(changeSimilarImagesMinSimilarity(similar, SIMILAR.minSimilarity)).toBe(similar);
  });
});
