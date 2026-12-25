import type { ReactElement } from "react";
import { cn } from "../../lib/cn";
import { workStatusFillClass, type WorkStatus } from "../../lib/work-status";

const MIN_VISIBLE_PERCENT = 2;

export function ProgressBar({
  percent,
  label,
  status = "inProgress",
  className,
}: {
  percent: number;
  /** Name of the bar for screen readers. */
  label: string;
  status?: WorkStatus;
  className?: string;
}): ReactElement {
  const value = Math.min(100, Math.max(0, percent));
  const width = value > 0 ? Math.max(MIN_VISIBLE_PERCENT, value) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className={cn("h-1 overflow-hidden rounded-full bg-border", className)}
    >
      <div className={cn("h-full rounded-full", workStatusFillClass(status))} style={{ width: `${width}%` }} />
    </div>
  );
}
