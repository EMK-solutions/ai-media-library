import type { ReactElement } from "react";
import { cn } from "../../lib/cn";
import { workStatusFillClass, type WorkStatus } from "../../lib/work-status";

/** Small mark beside a status word. It is hidden from screen readers, so always show the word too. */
export function StatusDot({ status, className }: { status: WorkStatus; className?: string }): ReactElement | null {
  if (status === "empty") return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        status === "notStarted" ? "border-[1.5px] border-muted-foreground" : workStatusFillClass(status),
        className,
      )}
    />
  );
}
