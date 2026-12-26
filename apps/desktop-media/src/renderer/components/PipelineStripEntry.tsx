import type { ReactElement } from "react";
import { Loader2 } from "lucide-react";
import { jobWorkStatus, type JobProgress } from "../../shared/folder-status";
import { cn } from "../lib/cn";
import { formatPartialPercent } from "../lib/folder-ai-summary-formatters";
import { failedCountLabel, workStatusLabel } from "../lib/work-status";
import { StatusDot } from "./ui/status-dot";

interface PipelineStripEntryProps {
  name: string;
  /** Null when the counts cannot be read. */
  progress: JobProgress | null;
  loading: boolean;
}

/**
 * One job: dot, name and value. A finished job shows only the green dot and one that has not started
 * only the empty circle. Screen readers hear "done" and "not started". The strip shows a job only for a
 * folder with files for it, so missing counts mean that nothing was started.
 */
export function PipelineStripEntry({ name, progress, loading }: PipelineStripEntryProps): ReactElement {
  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5" title={name} data-status="loading">
        <Loader2 size={16} aria-hidden="true" className="shrink-0 animate-spin" />
        {name}
      </span>
    );
  }
  const { done, failed, total } = progress ?? { done: 0, failed: 0, total: 0 };
  const countsStatus = jobWorkStatus({ done, failed, total });
  const status = countsStatus === "empty" ? "notStarted" : countsStatus;
  const failedLabel = status === "failed" ? null : failedCountLabel(failed);
  const value = workStatusLabel(status, { percent: formatPartialPercent(done, total) }).toLowerCase();
  return (
    <span className="inline-flex items-center gap-1.5" title={`${name}: ${value}`} data-status={status}>
      <StatusDot status={status} />
      {`${name} `}
      <span
        className={cn(
          (status === "done" || status === "notStarted") && "sr-only",
          status === "inProgress" && "font-semibold tabular-nums text-foreground",
          status === "failed" && "text-destructive",
        )}
      >
        {value}
      </span>
      {failedLabel ? (
        <span data-failed-count="" className="text-destructive">
          {failedLabel}
        </span>
      ) : null}
    </span>
  );
}
