"use client";

import type { CSSProperties, ReactElement, ReactNode } from "react";

function joinClasses(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export interface FaceTagsEntryCardProps {
  index: number;
  isSelected: boolean;
  onSelect: (index: number) => void;
  controls: ReactNode;
  /** Shown directly under the main controls row (e.g. person-tag suggestion + similarity). */
  suggestionRow?: ReactNode;
  badges?: ReactNode;
  details?: ReactNode;
  thumbnailStyle?: CSSProperties | null;
  /** Replaces the cropped photo when the source cannot be shown as an image, such as a video. */
  thumbnail?: ReactNode;
}

export function FaceTagsEntryCard({
  index,
  isSelected,
  onSelect,
  controls,
  suggestionRow,
  badges,
  details,
  thumbnailStyle,
  thumbnail,
}: FaceTagsEntryCardProps): ReactElement {
  return (
    <div
      onClick={() => onSelect(index)}
      className={joinClasses(
        "rounded-lg border p-3 transition-colors",
        isSelected ? "border-primary bg-tint" : "border-border hover:bg-accent",
      )}
    >
      <div className="flex gap-3">
        {thumbnail ? (
          <div className="size-[5.25rem] shrink-0 overflow-hidden rounded-md bg-muted" role="img" aria-label={`Face #${index + 1}`}>
            {thumbnail}
          </div>
        ) : thumbnailStyle ? (
          <div
            className="size-[5.25rem] shrink-0 rounded-md bg-muted"
            style={thumbnailStyle}
            role="img"
            aria-label={`Face #${index + 1}`}
          />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {controls}
          {suggestionRow}
          {badges}
          {details}
        </div>
      </div>
    </div>
  );
}
