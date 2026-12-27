import type { ReactElement } from "react";
import { Star } from "lucide-react";
import type { RatingReviewChoice, RatingReviewItem } from "../../../shared/rating-review-ipc";
import { splitFileNameAndComparableParent } from "../../lib/duplicate-files-display-paths";
import { UI_TEXT } from "../../lib/ui-text";
import { toFileUrl } from "../face-cluster-utils";
import { buttonClass } from "../ui/button-class";

function RatingValue({ rating }: { rating: number }): ReactElement {
  if (rating < 0) return <span className="text-muted-foreground">rejected</span>;
  if (rating === 0) return <span className="text-muted-foreground">unrated</span>;
  return (
    <span className="inline-flex items-center gap-0.5">
      {rating}
      <Star size={14} role="img" aria-label={rating === 1 ? "star" : "stars"} className="fill-current text-warning" />
    </span>
  );
}

export function RatingReviewRow({
  item,
  isBusy,
  onChoose,
}: {
  item: RatingReviewItem;
  isBusy: boolean;
  onChoose: (choice: RatingReviewChoice) => void;
}): ReactElement {
  const { fileName } = splitFileNameAndComparableParent(item.sourcePath);
  const url = toFileUrl(item.sourcePath);
  const thumbnailClass = "size-20 shrink-0 rounded-md bg-muted object-cover";
  const didWriteFail = item.reason === "write-failed";

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3">
      {item.mediaKind === "video" ? (
        <video className={thumbnailClass} src={url} muted preload="metadata" playsInline />
      ) : (
        <img className={thumbnailClass} src={url} alt="" loading="lazy" decoding="async" />
      )}
      <div className="min-w-0 flex-1 basis-60">
        <p className="truncate text-sm font-medium">{fileName}</p>
        <p className="truncate text-xs text-muted-foreground" title={item.sourcePath}>
          {item.sourcePath}
        </p>
        {didWriteFail ? <p className="mt-1 text-xs text-warning">{UI_TEXT.ratingReviewWriteFailed}</p> : null}
      </div>
      <div role="group" aria-label={fileName} className="flex flex-wrap gap-2">
        {didWriteFail ? (
          <button type="button" disabled={isBusy} onClick={() => onChoose("retry")} className={buttonClass()}>
            {UI_TEXT.ratingReviewRetry}
          </button>
        ) : null}
        <button type="button" disabled={isBusy} onClick={() => onChoose("app")} className={buttonClass()}>
          {UI_TEXT.ratingReviewKeepMine} <RatingValue rating={item.appRating} />
        </button>
        {item.fileRating !== null ? (
          <button type="button" disabled={isBusy} onClick={() => onChoose("file")} className={buttonClass()}>
            {UI_TEXT.ratingReviewUseFile} <RatingValue rating={item.fileRating} />
          </button>
        ) : null}
      </div>
    </li>
  );
}
