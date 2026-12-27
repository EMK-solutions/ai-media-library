import type { RatingReviewReason } from "../../src/shared/rating-review-ipc";

export interface StoredStarRating {
  starRating: number | null;
  /** Who made the rating. `null` for ratings from versions that did not store it. */
  origin: "app" | "file" | null;
  /** The last rating seen in the file, 0 when it has none. `null` when not known. */
  fileRating: number | null;
  review: RatingReviewReason | null;
}

export interface StarRatingInFile {
  /** False when the file could not be read. */
  isReadable: boolean;
  starRating: number | null;
  /** The app wrote its rating into the file just before. */
  isWrittenByApp: boolean;
}

/** What to store after a file was read. A rating made in the app is never replaced here. */
export function resolveStarRating(stored: StoredStarRating | null, file: StarRatingInFile): StoredStarRating {
  if (!file.isReadable && stored) return stored;
  const found = file.starRating ?? 0;
  if (!stored || !isMadeInApp(stored, found)) {
    return { starRating: file.starRating, origin: "file", fileRating: found, review: null };
  }
  const starRating = stored.starRating ?? 0;
  return { starRating, origin: "app", fileRating: found, review: reviewReason({ ...stored, starRating }, found, file) };
}

/** From an older version, a rating that is not in the file can only come from the app, or the file has changed. */
function isMadeInApp(stored: StoredStarRating, found: number): boolean {
  if (stored.origin !== null) return stored.origin === "app";
  return (stored.starRating ?? 0) > 0 && stored.starRating !== found;
}

function reviewReason(
  stored: StoredStarRating,
  found: number,
  file: StarRatingInFile,
): RatingReviewReason | null {
  if (found === stored.starRating) return null;
  if (file.isWrittenByApp) return "write-failed";
  if (found === stored.fileRating) return stored.review;
  // Programs often drop the rating when they save a file. That is no decision of the user.
  if (found === 0) return stored.review === "write-failed" ? stored.review : null;
  return "file-changed";
}
