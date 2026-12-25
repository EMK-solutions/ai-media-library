import type { FolderDuplicateScanResultPayload } from "../../shared/ipc";
import type { SimilarImagesSession } from "../components/similar-images/desktop-similar-images-workspace";
import type { InsightsSidebarSubSection, RotationReviewScope } from "../types/app-types";
import type { DuplicateFilesSession } from "../types/duplicate-files-session";
import type { DesktopNavigationState } from "../types/navigation-types";
import { filterDuplicateScanPayloadAfterMediaDeleted } from "./duplicate-files-session-after-delete";
import { duplicateScanSessionMatchesJobFinished } from "./folder-duplicate-scan-queue-helpers";
import { changeNavigation, closeAllViews } from "./navigation-state";

type State = DesktopNavigationState;
type ScanningSession = Extract<DuplicateFilesSession, { kind: "scanning" }>;
type DuplicateScanJob = { jobId: string; bundleId: string };

/** The way back to the Insights page that a view was opened from. */
function hubOf(page: InsightsSidebarSubSection): Partial<State> {
  return { insightsSubSection: page, insightsHubOpen: true };
}

export function showInsightsDashboard(state: State, folderPath: string): State {
  return changeNavigation(state, {
    insightsHubOpen: false,
    dashboardOpenedFromInsights: true,
    folderAiSummaryPathOverride: folderPath,
    mainPaneViewMode: "folderAiSummary",
  });
}

/** Runs before the folder loads. Leaves duplicates, Documents and Insights open. */
export function prepareFolderDashboard(state: State): State {
  return changeNavigation(closeSimilarImages(state), {
    folderAiSummaryPathOverride: null,
    dashboardOpenedFromInsights: false,
  });
}

export function closeDashboard(state: State): State {
  return changeNavigation(state, {
    folderAiSummaryPathOverride: null,
    mainPaneViewMode: "media",
    dashboardOpenedFromInsights: false,
    ...(state.dashboardOpenedFromInsights && hubOf("folder-analysis-status")),
  });
}

/** Stores the way back, unless a review or the edit suggestions are already open. */
function openImageEdits(state: State, scope: RotationReviewScope | null): State {
  const { mainPaneViewMode: mode, mainPaneReturnTarget: target } = state;
  return changeNavigation(state, {
    mainPaneReturnTarget: mode === "imageEditSuggestions" ? target : mode,
    mainPaneViewMode: "imageEditSuggestions",
    rotationReviewScope: scope,
  });
}

export function showRotationReview(
  state: State,
  { scope, fromInsights }: { scope: RotationReviewScope; fromInsights: boolean },
): State {
  return changeNavigation(openImageEdits(state, scope), {
    rotationReviewOpenedFromInsights: fromInsights,
    insightsHubOpen: fromInsights ? false : state.insightsHubOpen,
  });
}

export function showImageEditSuggestions(state: State): State {
  return openImageEdits(state, null);
}

/** Closes the rotation review or the edit suggestions. A dashboard below keeps its folder and mark. */
export function closeMainPaneView(state: State): State {
  return changeNavigation(state, {
    rotationReviewScope: null,
    mainPaneViewMode: state.mainPaneReturnTarget,
    rotationReviewOpenedFromInsights: false,
    ...(state.rotationReviewOpenedFromInsights && hubOf("wrongly-rotated-images")),
  });
}

/** Runs before the scan request, whose view opens only once it is accepted. */
export function markDuplicateScan(state: State, fromInsights: boolean): State {
  return changeNavigation(state, {
    duplicateScanLaunchedFromInsights: fromInsights,
    insightsHubOpen: fromInsights ? false : state.insightsHubOpen,
  });
}

export function showDuplicateScan(state: State, session: ScanningSession): State {
  return changeNavigation(state, { duplicateFilesSession: session, duplicateFilesPage: 0 });
}

function isWaitingFor(session: DuplicateFilesSession | null, job: DuplicateScanJob): boolean {
  return session?.kind === "scanning" && duplicateScanSessionMatchesJobFinished(session, job);
}

/** The page goes back to 0 also when the job is not the one the view waits for. */
export function applyDuplicateScanResult(
  state: State,
  { result, ...job }: DuplicateScanJob & { result: FolderDuplicateScanResultPayload },
): State {
  return changeNavigation(state, {
    duplicateFilesSession: isWaitingFor(state.duplicateFilesSession, job)
      ? { kind: "ready", payload: result }
      : state.duplicateFilesSession,
    duplicateFilesPage: 0,
  });
}

/** For a job without result. Keeps the page and the "from Insights" mark. */
export function endDuplicateScan(state: State, job: DuplicateScanJob): State {
  return isWaitingFor(state.duplicateFilesSession, job)
    ? changeNavigation(state, { duplicateFilesSession: null })
    : state;
}

export function removeDeletedDuplicates(state: State, mediaItemIds: readonly string[]): State {
  const session = state.duplicateFilesSession;
  if (session?.kind !== "ready") return state;
  const deleted = new Set(mediaItemIds);
  const isShown = session.payload.rows.some((row) =>
    [row, ...row.duplicates].some((file) => deleted.has(file.mediaItemId)),
  );
  if (!isShown) return state;
  const payload = filterDuplicateScanPayloadAfterMediaDeleted(session.payload, mediaItemIds);
  return changeNavigation(state, { duplicateFilesSession: { kind: "ready", payload } });
}

export function closeDuplicateFiles(state: State): State {
  return changeNavigation(state, {
    duplicateFilesSession: null,
    duplicateFilesPage: 0,
    duplicateScanLaunchedFromInsights: false,
    ...(state.duplicateScanLaunchedFromInsights && hubOf("duplicate-files")),
  });
}

export function showSimilarImages(state: State, session: SimilarImagesSession): State {
  return changeNavigation(closeAllViews(state), { similarImagesSession: session });
}

export function changeSimilarImagesMinSimilarity(state: State, minSimilarity: number): State {
  const session = state.similarImagesSession;
  return changeNavigation(state, {
    similarImagesSession: session && session.minSimilarity !== minSimilarity ? { ...session, minSimilarity } : session,
    similarImagesPage: 0,
  });
}

export function closeSimilarImages(state: State): State {
  return changeNavigation(state, { similarImagesSession: null, similarImagesPage: 0 });
}
