"use client";

import type { ReactElement } from "react";

export interface FaceTagPersonSuggestionRowProps {
  tagLabel: string;
  /** Cosine similarity in 0–1: this face vs the person’s embedding centroid (not detection confidence). */
  similarityScore: number;
  onAssign: () => void;
  disabled?: boolean;
  assignButtonClassName?: string;
  metricsClassName?: string;
}

/**
 * One-click assign for embedding-based person guess + similarity percentage.
 */
export function FaceTagPersonSuggestionRow({
  tagLabel,
  similarityScore,
  onAssign,
  disabled,
  assignButtonClassName,
  metricsClassName,
}: FaceTagPersonSuggestionRowProps): ReactElement {
  const pctLabel = `${(clamp01(similarityScore) * 100).toFixed(1)}%`;
  return (
    <div
      className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled}
        title={`${pctLabel} similar (face embedding vs ${tagLabel}'s person centroid). Click to assign.`}
        className={
          assignButtonClassName ??
          "inline-flex h-7 min-w-0 max-w-full items-center rounded-md border border-border bg-transparent px-2.5 py-0 text-xs font-medium text-foreground hover:bg-accent"
        }
        onClick={(event) => {
          event.stopPropagation();
          onAssign();
        }}
      >
        <span className="truncate">{tagLabel}</span>&nbsp;?
      </button>
      <span className={metricsClassName ?? "tabular-nums"}>Similarity: {pctLabel}</span>
    </div>
  );
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
}
