import { useState, type ReactElement } from "react";
import { useRatingReviews } from "../../hooks/use-rating-reviews";
import { formatCount } from "../../lib/progress-stats-format";
import { UI_TEXT } from "../../lib/ui-text";
import { ConfirmActionDialog } from "../ConfirmActionDialog";
import { buttonClass } from "../ui/button-class";
import { Notice } from "../ui/notice";
import { RatingReviewRow } from "./RatingReviewRow";

function countText(shown: number, total: number): string {
  if (shown < total) return `First ${formatCount(shown)} of ${formatCount(total)} files`;
  return total === 1 ? "1 file" : `${formatCount(total)} files`;
}

/** Files whose rating differs from the one made in the app. The user decides which one stays. */
export function RatingReviewWorkspace(): ReactElement {
  const { list, isBusy, error, resolve } = useRatingReviews();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-4 md:px-8">
      {error ? <Notice tone="failed">{error}</Notice> : null}
      {list?.total === 0 ? (
        <p className="text-sm text-muted-foreground">{UI_TEXT.ratingReviewEmpty}</p>
      ) : null}
      {list && list.total > 0 ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{countText(list.items.length, list.total)}</p>
            {list.total > 1 ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void resolve("all", "app")}
                  className={buttonClass({ variant: "primary" })}
                >
                  {UI_TEXT.ratingReviewKeepAllMine}
                </button>
                <button type="button" disabled={isBusy} onClick={() => setIsConfirmOpen(true)} className={buttonClass()}>
                  {UI_TEXT.ratingReviewUseAllFiles}
                </button>
              </div>
            ) : null}
          </div>
          <ul aria-label={UI_TEXT.insightsRatingReviewNav} className="list-none space-y-2 p-0">
            {list.items.map((item) => (
              <RatingReviewRow
                key={item.mediaItemId}
                item={item}
                isBusy={isBusy}
                onChoose={(choice) => void resolve([item.mediaItemId], choice)}
              />
            ))}
          </ul>
        </>
      ) : null}
      <ConfirmActionDialog
        open={isConfirmOpen}
        title={UI_TEXT.ratingReviewUseAllFilesTitle}
        confirmLabel={UI_TEXT.ratingReviewUseAllFiles}
        isBusy={isBusy}
        onCancel={() => setIsConfirmOpen(false)}
        onConfirm={() => void resolve("all", "file").then(() => setIsConfirmOpen(false))}
      >
        {`Your ratings for ${countText(list?.total ?? 0, list?.total ?? 0)} are replaced. This cannot be undone.`}
      </ConfirmActionDialog>
    </div>
  );
}
