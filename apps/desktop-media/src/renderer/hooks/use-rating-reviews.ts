import { useCallback, useEffect, useState } from "react";
import type { RatingReviewChoice, RatingReviewList } from "../../shared/rating-review-ipc";
import { loadRatingReviews, resolveRatingReviews } from "../actions/rating-review-actions";
import { useDesktopStore, useDesktopStoreApi } from "../stores/desktop-store";

interface RatingReviews {
  /** `null` until it is loaded. */
  list: RatingReviewList | null;
  isBusy: boolean;
  error: string | null;
  resolve: (mediaItemIds: string[] | "all", choice: RatingReviewChoice) => Promise<void>;
}

function failedWritesMessage(count: number): string {
  return count === 1
    ? "1 rating could not be saved in its file."
    : `${count} ratings could not be saved in their files.`;
}

/** The card of the last scan has nothing left to offer. */
function forgetScanConflicts(store: ReturnType<typeof useDesktopStoreApi>): void {
  const summary = store.getState().metadataSummary;
  if (summary?.ratingConflicts) store.setState({ metadataSummary: { ...summary, ratingConflicts: 0 } });
}

/** The ratings to review. Loads them again after each scan. */
export function useRatingReviews(): RatingReviews {
  const [list, setList] = useState<RatingReviewList | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const lastScanJobId = useDesktopStore((s) => s.lastMetadataScanCompletion?.jobId ?? null);

  const store = useDesktopStoreApi();

  const reload = useCallback(async (): Promise<void> => {
    try {
      const loaded = await loadRatingReviews();
      setList(loaded);
      if (loaded.total === 0) forgetScanConflicts(store);
      setLoadError(null);
    } catch {
      setLoadError("The list could not be loaded.");
    }
  }, [store]);

  useEffect(() => {
    void reload();
  }, [reload, lastScanJobId]);

  const resolve = useCallback(
    async (mediaItemIds: string[] | "all", choice: RatingReviewChoice): Promise<void> => {
      setIsBusy(true);
      setError(null);
      try {
        const { failedWrites } = await resolveRatingReviews({ mediaItemIds, choice });
        if (failedWrites > 0) setError(failedWritesMessage(failedWrites));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "The choice could not be saved.");
      }
      await reload();
      setIsBusy(false);
    },
    [reload],
  );

  return { list, isBusy, error: error ?? loadError, resolve };
}
