import type { FolderAiPipelineCounts, FolderAiSidebarRollup } from "../../shared/ipc";
import { formatGroupedInt } from "./folder-ai-summary-formatters";
import { UI_TEXT } from "./ui-text";

/** How far a job is for a set of files. Every status mark, word and color in the app comes from it. */
export type WorkStatus = "empty" | "notStarted" | "inProgress" | "attention" | "failed" | "done";

/** `failed` means every file failed. A finished run with some failed files is `done`, see `failedCountLabel`. */
export function pipelineWorkStatus(pipeline: FolderAiPipelineCounts): WorkStatus {
  const { doneCount, failedCount, totalImages } = pipeline;
  if (totalImages <= 0) return "empty";
  const processed = Math.min(doneCount + failedCount, totalImages);
  if (processed === 0) return "notStarted";
  if (processed < totalImages) return "inProgress";
  if (doneCount <= 0) return "failed";
  if ((pipeline.issueCount ?? 0) > 0 || (pipeline.speechMissingSearchCount ?? 0) > 0) return "attention";
  return "done";
}

const ROLLUP_STATUS: Record<FolderAiSidebarRollup, WorkStatus | "photoWaiting"> = {
  empty: "empty",
  not_done: "notStarted",
  partial: "inProgress",
  all_done: "done",
  photo_analysis_waiting: "photoWaiting",
  failed: "failed",
};

/** `photoWaiting`: only image analysis is left. The user chooses its color in Settings. */
export function rollupWorkStatus(rollup: FolderAiSidebarRollup): WorkStatus | "photoWaiting" {
  return ROLLUP_STATUS[rollup];
}

const TEXT_CLASS: Record<WorkStatus, string> = {
  empty: "text-muted-foreground",
  notStarted: "text-muted-foreground",
  inProgress: "text-primary",
  attention: "text-warning",
  failed: "text-destructive",
  done: "text-success",
};

export function workStatusTextClass(status: WorkStatus): string {
  return TEXT_CLASS[status];
}

const FILL_CLASS: Record<WorkStatus, string> = {
  empty: "bg-muted-foreground",
  notStarted: "bg-muted-foreground",
  inProgress: "bg-highlight",
  attention: "bg-warning",
  // `bg-destructive` is the darker red for buttons and is too dark for a small mark.
  failed: "bg-[hsl(var(--destructive-text))]",
  done: "bg-success",
};

export function workStatusFillClass(status: WorkStatus): string {
  return FILL_CLASS[status];
}

export function workStatusLabel(status: WorkStatus, detail?: { percent?: string }): string {
  switch (status) {
    case "empty":
      return "—";
    case "notStarted":
      return UI_TEXT.workStatusNotStarted;
    case "inProgress":
      return detail?.percent ?? UI_TEXT.workStatusInProgress;
    case "attention":
      return UI_TEXT.workStatusAttention;
    case "failed":
      return UI_TEXT.workStatusFailed;
    case "done":
      return UI_TEXT.workStatusDone;
  }
}

/** The red count beside a status, for example "3 failed". Null when no file failed. */
export function failedCountLabel(count: number): string | null {
  return count > 0 ? `${formatGroupedInt(count)} failed` : null;
}
