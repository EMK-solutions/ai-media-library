import type { RatingReviewItem, RatingReviewList, RatingReviewReason } from "../../src/shared/rating-review-ipc";
import { getDesktopDatabase } from "./client";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { storeStarRating } from "./media-item-star-rating-update";

const LIST_LIMIT = 200;
const LISTED = `library_id = ? AND star_rating_review IS NOT NULL AND deleted_at IS NULL`;

export type ReviewSelection = readonly string[] | "all";

export function listStarRatingReviews(libraryId = DEFAULT_LIBRARY_ID): RatingReviewList {
  const db = getDesktopDatabase();
  const items = db
    .prepare(
      `SELECT id AS mediaItemId, source_path AS sourcePath,
              CASE WHEN media_kind = 'video' THEN 'video' ELSE 'image' END AS mediaKind,
              star_rating_review AS reason, COALESCE(star_rating, 0) AS appRating,
              file_star_rating AS fileRating
       FROM media_items WHERE ${LISTED} ORDER BY source_path LIMIT ${LIST_LIMIT}`,
    )
    .all(libraryId) as RatingReviewItem[];
  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM media_items WHERE ${LISTED}`).get(libraryId) as {
    total: number;
  };
  return { items, total };
}

interface ReviewRow {
  id: string;
  source_path: string;
  ai_metadata: string | null;
  star_rating: number | null;
  file_star_rating: number | null;
  star_rating_review: RatingReviewReason;
}

export interface ReviewedStarRating {
  mediaItemId: string;
  sourcePath: string;
  starRating: number;
  reason: RatingReviewReason;
}

/** Skips ids that are not in the list any more. */
function readSelected(selection: ReviewSelection, libraryId: string): ReviewRow[] {
  const db = getDesktopDatabase();
  const columns = `id, source_path, ai_metadata, star_rating, file_star_rating, star_rating_review`;
  if (selection === "all") {
    return db.prepare(`SELECT ${columns} FROM media_items WHERE ${LISTED}`).all(libraryId) as ReviewRow[];
  }
  const readOne = db.prepare(`SELECT ${columns} FROM media_items WHERE ${LISTED} AND id = ?`);
  return selection.flatMap((id) => (readOne.get(libraryId, id) as ReviewRow | undefined) ?? []);
}

/** The current ratings of the app for the selected photos that are still in the list. */
export function readStarRatingReviews(
  selection: ReviewSelection,
  libraryId = DEFAULT_LIBRARY_ID,
): ReviewedStarRating[] {
  return readSelected(selection, libraryId).map((row) => ({
    mediaItemId: row.id,
    sourcePath: row.source_path,
    starRating: row.star_rating ?? 0,
    reason: row.star_rating_review,
  }));
}

/** Keeps the ratings of the app and takes the photos off the list. The files are not changed here. */
export function keepAppStarRatings(selection: ReviewSelection, libraryId = DEFAULT_LIBRARY_ID): void {
  const db = getDesktopDatabase();
  const clear = db.prepare(`UPDATE media_items SET star_rating_review = NULL WHERE id = ?`);
  db.transaction(() => readSelected(selection, libraryId).forEach((row) => clear.run(row.id)))();
}

/**
 * Replaces the ratings of the app. From then on, these photos follow their files again. Returns their paths.
 * Photos whose rating in the file is not known stay in the list.
 */
export function takeFileStarRatings(selection: ReviewSelection, libraryId = DEFAULT_LIBRARY_ID): string[] {
  return getDesktopDatabase().transaction(() =>
    readSelected(selection, libraryId).flatMap((row) => {
      const starRating = row.file_star_rating;
      if (starRating === null) return [];
      storeStarRating({ id: row.id, aiMetadata: row.ai_metadata, starRating, origin: "file", libraryId });
      return row.source_path;
    }),
  )();
}

export function isFileStarRatingUnknown(sourcePath: string, libraryId = DEFAULT_LIBRARY_ID): boolean {
  return !!getDesktopDatabase()
    .prepare(`SELECT 1 FROM media_items WHERE library_id = ? AND source_path = ? AND file_star_rating IS NULL`)
    .get(libraryId, sourcePath);
}

export function storeFileStarRating(sourcePath: string, starRating: number, libraryId = DEFAULT_LIBRARY_ID): void {
  getDesktopDatabase()
    .prepare(`UPDATE media_items SET file_star_rating = ? WHERE library_id = ? AND source_path = ?`)
    .run(starRating, libraryId, sourcePath);
}

/** Does nothing when the photo has a newer rating than the one that was being written, or the file already has it. */
export function markStarRatingWriteFailed(
  sourcePath: string,
  starRating: number,
  libraryId = DEFAULT_LIBRARY_ID,
): void {
  getDesktopDatabase()
    .prepare(
      `UPDATE media_items SET star_rating_review = 'write-failed'
       WHERE library_id = ? AND source_path = ? AND star_rating_origin = 'app' AND star_rating = ?
         AND star_rating IS NOT file_star_rating`,
    )
    .run(libraryId, sourcePath, starRating);
}
