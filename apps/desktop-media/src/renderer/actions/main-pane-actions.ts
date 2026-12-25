import {
  changeSimilarImagesMinSimilarity,
  closeDashboard,
  closeDuplicateFiles,
  closeMainPaneView,
  closeSimilarImages,
  markDuplicateScan,
  removeDeletedDuplicates,
  showDuplicateScan,
  showImageEditSuggestions,
  showInsightsDashboard,
  showRotationReview,
  showSimilarImages,
} from "../lib/navigation-main-pane";
import type { UpdateNavigation } from "../types/navigation-types";
import { enqueueFolderDuplicateScan } from "./duplicate-files-actions";
import { createSimilarImagesActions } from "./similar-images-actions";

/** Actions for the views that cover a page: dashboard, rotation review, duplicates, similar images. */
export interface MainPaneActions {
  /** Resolves when the scan is accepted or refused, not when it is finished. */
  checkDuplicateFiles: (request: {
    folderPath: string;
    recursive: boolean;
    fromInsights: boolean;
  }) => Promise<void>;
  closeDuplicateFiles: () => void;
  removeDeletedDuplicates: (mediaItemIds: readonly string[]) => void;
  openInsightsDashboard: (folderPath: string) => void;
  closeDashboard: () => void;
  openRotationReview: (request: {
    folderPath: string;
    includeSubfolders: boolean;
    fromInsights: boolean;
  }) => void;
  openImageEditSuggestions: () => void;
  /** Closes the rotation review or the image edit suggestions. */
  closeMainPaneView: () => void;
  findSimilarImages: (sourcePath: string) => void;
  changeSimilarImagesMinSimilarity: (minSimilarity: number) => void;
  closeSimilarImages: () => void;
}

export function createMainPaneActions(deps: {
  update: UpdateNavigation;
  onDuplicateScanStarted: () => void;
}): MainPaneActions {
  const { update, onDuplicateScanStarted } = deps;
  const similarImages = createSimilarImagesActions({
    openView: (session) => update((state) => showSimilarImages(state, session)),
  });

  return {
    async checkDuplicateFiles({ folderPath, recursive, fromInsights }) {
      // Before the request: a section opened while it is pending clears the mark again.
      update((state) => markDuplicateScan(state, fromInsights));
      const result = await enqueueFolderDuplicateScan({ folderPath, recursive });
      if (!result.ok) {
        window.desktopApi._logToMain(`[duplicate-scan] ${result.error}`);
        return;
      }
      const { bundleId, jobId } = result;
      update((state) =>
        showDuplicateScan(state, { kind: "scanning", bundleId, jobId, folderPath, recursive }),
      );
      onDuplicateScanStarted();
    },
    closeDuplicateFiles() {
      update(closeDuplicateFiles);
    },
    removeDeletedDuplicates(mediaItemIds) {
      update((state) => removeDeletedDuplicates(state, mediaItemIds));
    },
    openInsightsDashboard(folderPath) {
      update((state) => showInsightsDashboard(state, folderPath));
    },
    closeDashboard() {
      update(closeDashboard);
    },
    openRotationReview({ folderPath, includeSubfolders, fromInsights }) {
      update((state) =>
        showRotationReview(state, { scope: { folderPath, includeSubfolders }, fromInsights }),
      );
    },
    openImageEditSuggestions() {
      update(showImageEditSuggestions);
    },
    closeMainPaneView() {
      update(closeMainPaneView);
    },
    findSimilarImages(sourcePath) {
      similarImages.openSimilarImagesView({ sourcePath });
    },
    changeSimilarImagesMinSimilarity(minSimilarity) {
      update((state) => changeSimilarImagesMinSimilarity(state, minSimilarity));
    },
    closeSimilarImages() {
      update(closeSimilarImages);
    },
  };
}
