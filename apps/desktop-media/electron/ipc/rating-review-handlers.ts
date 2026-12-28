import { app, ipcMain } from "electron";
import {
  RATING_REVIEW_IPC_CHANNELS,
  type RatingReviewChoice,
  type RatingReviewList,
  type RatingReviewResolveResult,
} from "../../src/shared/rating-review-ipc";
import { DEFAULT_LIBRARY_ID } from "../db/folder-analysis-status";
import {
  keepAppStarRatings,
  listStarRatingReviews,
  readStarRatingReviews,
  takeFileStarRatings,
  type ReviewSelection,
} from "../db/star-rating-review";
import { beginUserFileWrite } from "../lib/user-file-writes";
import { readSettings } from "../storage";
import { notifyRendererMetadataRefresh, writeStarRatingIntoFile } from "./star-rating-file-write";

function parseSelection(value: unknown): ReviewSelection | null {
  if (value === "all") return value;
  return Array.isArray(value) && value.every((id): id is string => typeof id === "string") ? value : null;
}

function parseChoice(value: unknown): RatingReviewChoice | null {
  return value === "app" || value === "file" || value === "retry" ? value : null;
}

/**
 * Returns how many failed. Each photo leaves the list only after its own write, and is read just before it:
 * the user can rate it again, or close the app, while the others are written.
 */
async function writeIntoFiles(mediaItemIds: string[]): Promise<number> {
  let failed = 0;
  for (const id of mediaItemIds) {
    const [review] = readStarRatingReviews([id]);
    if (!review) continue;
    try {
      await writeStarRatingIntoFile(review.sourcePath, review.starRating, DEFAULT_LIBRARY_ID);
    } catch (error) {
      failed += 1;
      console.warn("[star-rating] file write failed:", error instanceof Error ? error.message : error);
    }
  }
  return failed;
}

async function resolveReviews(selection: ReviewSelection, choice: RatingReviewChoice): Promise<number> {
  if (choice === "file") {
    notifyRendererMetadataRefresh(takeFileStarRatings(selection), DEFAULT_LIBRARY_ID);
    return 0;
  }
  const { folderScanning } = await readSettings(app.getPath("userData"));
  const reviews = readStarRatingReviews(selection);
  // "Keep mine" for a failed write means: leave the file as it is.
  const toWrite = reviews.filter(
    ({ reason }) =>
      choice === "retry" || (folderScanning.writeEmbeddedMetadataOnUserEdit && reason !== "write-failed"),
  );
  const writeIds = new Set(toWrite.map((review) => review.mediaItemId));
  keepAppStarRatings(reviews.map((review) => review.mediaItemId).filter((id) => !writeIds.has(id)));
  return writeIntoFiles([...writeIds]);
}

export function registerRatingReviewHandlers(): void {
  ipcMain.handle(RATING_REVIEW_IPC_CHANNELS.list, (): RatingReviewList => listStarRatingReviews());

  ipcMain.handle(
    RATING_REVIEW_IPC_CHANNELS.resolve,
    async (_event, ids: unknown, requestedChoice: unknown): Promise<RatingReviewResolveResult> => {
      const selection = parseSelection(ids);
      const choice = parseChoice(requestedChoice);
      if (!selection || !choice) return { ok: false, error: "Unknown choice." };
      const endFileWrite = beginUserFileWrite();
      if (!endFileWrite) return { ok: false, error: "The app is restarting." };
      try {
        return { ok: true, failedWrites: await resolveReviews(selection, choice) };
      } finally {
        endFileWrite();
      }
    },
  );
}
