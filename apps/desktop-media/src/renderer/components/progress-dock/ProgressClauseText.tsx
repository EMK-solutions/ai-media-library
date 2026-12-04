import type { ReactElement, ReactNode } from "react";
import { progressClauseSeparator } from "../../lib/progress-stats-format";

/** Padding, not text spaces: HTML collapses repeated spaces to one. */
export function ProgressClauseDivider(): ReactElement {
  return (
    <span className="inline-block px-[3ch] text-muted-foreground" aria-hidden="true">
      |
    </span>
  );
}

/** Renders progress clauses with a padded pipe. Non-strings and single clauses pass through. */
export function ProgressClauseText({ text }: { text: ReactNode }): ReactNode {
  if (typeof text !== "string" || !text.includes(progressClauseSeparator)) {
    return text;
  }
  const parts = text.split(progressClauseSeparator).filter((part) => part.length > 0);
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center">
      {parts.map((part, index) => (
        <span key={`${index}:${part}`} className="inline-flex items-center">
          {index > 0 ? <ProgressClauseDivider /> : null}
          <span>{part}</span>
        </span>
      ))}
    </span>
  );
}
