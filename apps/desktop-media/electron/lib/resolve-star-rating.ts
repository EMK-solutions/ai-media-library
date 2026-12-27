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
}

/** What to store after a file was read. A rating made in the app is never replaced here. */
export function resolveStarRating(stored: StoredStarRating | null, file: StarRatingInFile): StoredStarRating {
  if (!file.isReadable && stored) return stored;
  const found = file.starRating ?? 0;
  if (!stored || !isMadeInApp(stored, found)) {
    return { starRating: file.starRating, origin: "file", fileRating: found, review: null };
  }
  return { starRating: stored.starRating ?? 0, origin: "app", fileRating: found, review: reviewReason(stored, found) };
}

/** After the app wrote `written` into the file. The reader does not see the rating in every file format. */
export function resolveWrittenStarRating(stored: StoredStarRating, written: number): StoredStarRating {
  return { ...stored, fileRating: written, review: null };
}

/** Versions that do not store who made a rating also leave the stored rating of the file as it was. */
function isMadeInApp(stored: StoredStarRating, found: number): boolean {
  if (stored.origin === "app") return true;
  // The app cannot reject a photo, so that comes from a file.
  if (stored.starRating === null || stored.starRating < 0 || stored.starRating === found) return false;
  // Without an origin, 0 is most likely the "not rated" that many cameras write into their files.
  return stored.origin === null ? stored.starRating > 0 : stored.starRating !== stored.fileRating;
}

function reviewReason(stored: StoredStarRating, found: number): RatingReviewReason | null {
  if (found === stored.starRating) return null;
  if (found === stored.fileRating) return stored.review;
  // Programs often drop the rating when they save a file. That is no decision of the user.
  if (found === 0) return stored.review === "write-failed" ? stored.review : null;
  // An old photo that was rated again before the file was read: nothing shows that the file has changed.
  if (stored.origin === "app" && stored.fileRating === null) return stored.review;
  return "file-changed";
}
