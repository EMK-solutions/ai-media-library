import { type ReactElement } from "react";
import { MediaItemStarRating } from "@emk/media-viewer";
import { buttonClass } from "./ui/button-class";

export type RatingOperator = "gte" | "eq";

export function aiRatingStarsToAestheticMin(stars: number): number | undefined {
  if (!Number.isFinite(stars) || stars < 1) {
    return undefined;
  }
  return Math.min(10, Math.max(1, (Math.trunc(stars) - 1) * 2 + 1));
}

export function aestheticMinToAiRatingStars(value: number | undefined): number | null {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.min(5, Math.max(1, Math.ceil((value ?? 0) / 2)));
}

export function SmartAlbumRatingFilterRow({
  label,
  value,
  operator,
  onOperatorChange,
  onChange,
}: {
  label: string;
  value: number | null;
  operator: RatingOperator;
  onOperatorChange: (next: RatingOperator) => void;
  onChange: (next: number | null) => void;
}): ReactElement {
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-x-1 gap-y-1">
      <span className="shrink-0 text-sm">{label}</span>
      <button
        type="button"
        className={buttonClass({ size: "iconSm", className: "tabular-nums" })}
        onClick={() => onOperatorChange(operator === "gte" ? "eq" : "gte")}
        aria-label={`${label} operator`}
        title="Click to switch between ≥ and ="
      >
        {operator === "gte" ? "≥" : "="}
      </button>
      <div className="ml-2 flex min-w-0 items-center">
        <MediaItemStarRating
          starRating={value}
          onChange={(next) => onChange(next > 0 ? next : null)}
          expanded
          tone="onCard"
        />
      </div>
    </div>
  );
}
