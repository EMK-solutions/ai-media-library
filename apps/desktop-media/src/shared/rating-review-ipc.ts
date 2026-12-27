/** IPC contract for ratings that differ from the file. Use `window.desktopApi.ratingReview` in the renderer. */

export const RATING_REVIEW_IPC_CHANNELS = {
  list: "rating-review:list",
  resolve: "rating-review:resolve",
} as const;

/**
 * - `file-changed`: rated in the app, then another program changed the rating in the file.
 * - `write-failed`: the rating from the app could not be saved into the file.
 */
export type RatingReviewReason = "file-changed" | "write-failed";

/** `app` keeps the rating of the app, `file` takes the one of the file, `retry` saves the app's into the file. */
export type RatingReviewChoice = "app" | "file" | "retry";

export interface RatingReviewItem {
  mediaItemId: string;
  sourcePath: string;
  mediaKind: "image" | "video";
  reason: RatingReviewReason;
  /** 0 = unrated. */
  appRating: number;
  /** 0 = unrated, -1 = rejected. */
  /** `null` when the file cannot be read. */
  fileRating: number | null;
}

export interface RatingReviewList {
  /** The first ones, sorted by path. */
  items: RatingReviewItem[];
  /** All of them. */
  total: number;
}

export type RatingReviewResolveResult =
  | { ok: true; failedWrites: number }
  | { ok: false; error: string };

export interface RatingReviewDesktopApi {
  list: () => Promise<RatingReviewList>;
  resolve: (mediaItemIds: string[] | "all", choice: RatingReviewChoice) => Promise<RatingReviewResolveResult>;
}
