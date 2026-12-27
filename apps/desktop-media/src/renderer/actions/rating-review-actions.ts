import type { RatingReviewChoice, RatingReviewList } from "../../shared/rating-review-ipc";

export async function loadRatingReviews(): Promise<RatingReviewList> {
  return window.desktopApi.ratingReview.list();
}

/** Decides which rating stays. Returns how many ratings could not be saved into their files. */
export async function resolveRatingReviews(params: {
  mediaItemIds: string[] | "all";
  choice: RatingReviewChoice;
}): Promise<{ failedWrites: number }> {
  const result = await window.desktopApi.ratingReview.resolve(params.mediaItemIds, params.choice);
  if (!result.ok) throw new Error(result.error);
  return { failedWrites: result.failedWrites };
}
