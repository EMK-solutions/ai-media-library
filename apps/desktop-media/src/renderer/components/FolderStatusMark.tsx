import type { ReactElement } from "react";
import { Loader2, Square, SquareCheck, SquareMinus, SquareX, type LucideIcon } from "lucide-react";
import type { JobWorkStatus } from "../../shared/folder-status";
import { cn } from "../lib/cn";
import { workStatusTextClass } from "../lib/work-status";

/** Each state has its own shape, so that the marks can be told apart without color. */
const STATUS_ICON: Record<JobWorkStatus, LucideIcon> = {
  empty: Square,
  notStarted: Square,
  inProgress: SquareMinus,
  failed: SquareX,
  done: SquareCheck,
};

interface FolderStatusMarkProps {
  /** An AI job runs for the folder. */
  running: boolean;
  /** Null without counts. */
  status: JobWorkStatus | null;
  /** The counts could not be read. Without them there is no mark, only the title. */
  unavailable: boolean;
  /** Without a selected job there is no mark. The box stays, so that the folder name does not move. */
  hasJobs: boolean;
  title: string | undefined;
}

/** The mark beside a folder. It is hidden from screen readers, so describe the status beside it. */
export function FolderStatusMark({ running, status, unavailable, hasJobs, title }: FolderStatusMarkProps): ReactElement {
  const statusOrReason = status ?? (unavailable ? "unavailable" : "loading");
  const state = running ? "running" : hasJobs ? statusOrReason : undefined;
  return (
    <span className="inline-flex size-4 shrink-0 items-center justify-center" title={title} data-folder-status={state}>
      {state === undefined || state === "unavailable" ? null : <FolderStatusIcon state={state} />}
    </span>
  );
}

function FolderStatusIcon({ state }: { state: JobWorkStatus | "running" | "loading" }): ReactElement {
  if (state === "running" || state === "loading") {
    return (
      <Loader2
        className={cn("block shrink-0 animate-spin", state === "running" ? "text-primary" : "text-muted-foreground")}
        size={16}
        strokeWidth={2.1}
        aria-hidden="true"
      />
    );
  }
  const Icon = STATUS_ICON[state];
  return (
    <Icon
      className={cn("block shrink-0", workStatusTextClass(state))}
      size={16}
      strokeWidth={state === "empty" ? 1.6 : 2.1}
      aria-hidden="true"
    />
  );
}
