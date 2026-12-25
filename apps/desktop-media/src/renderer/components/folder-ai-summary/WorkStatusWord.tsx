import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "../../lib/cn";
import { failedCountLabel, workStatusTextClass, type WorkStatus } from "../../lib/work-status";

/** Status word of a card or of one column in it, with the red count of failed files beside it. */
export function WorkStatusWord({
  status,
  label,
  failedCount = 0,
}: {
  status: WorkStatus;
  label: string;
  /** Not shown when every file failed, because the word says so. */
  failedCount?: number;
}): ReactElement {
  const failedLabel = status === "failed" ? null : failedCountLabel(failedCount);
  return (
    <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-x-2 whitespace-nowrap text-xs font-medium">
      <span className={cn("inline-flex items-center gap-1", workStatusTextClass(status))}>
        {status === "done" ? <Check size={14} aria-hidden="true" /> : null}
        {label}
      </span>
      {failedLabel ? (
        <span data-failed-count="" className="text-destructive">
          {failedLabel}
        </span>
      ) : null}
    </span>
  );
}
