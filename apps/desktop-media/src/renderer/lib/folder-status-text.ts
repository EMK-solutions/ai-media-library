import {
  folderWorkStatus,
  jobWorkStatus,
  type FolderStatusJobId,
  type FolderStatusProgress,
  type JobProgress,
} from "../../shared/folder-status";
import { formatGroupedInt } from "./folder-ai-summary-formatters";
import { UI_TEXT } from "./ui-text";
import { failedCountLabel, workStatusLabel } from "./work-status";

interface FolderStatusTextArgs {
  running: boolean;
  progress: FolderStatusProgress | undefined;
  jobs: readonly FolderStatusJobId[];
  /** The counts could not be read. Only matters for a folder without counts. */
  unavailable: boolean;
}

function statusLine({ running, progress, jobs, unavailable }: FolderStatusTextArgs): string {
  if (running) return UI_TEXT.jobRunning;
  const status = folderWorkStatus(progress, jobs);
  if (status === null) return unavailable ? UI_TEXT.folderStatusUnavailable : UI_TEXT.folderStatusLoading;
  return status === "empty" ? UI_TEXT.folderStatusNoFiles : workStatusLabel(status);
}

/** For example "Image analysis: 40 of 148, 3 failed". Null for a job without open or failed files. */
function jobLine(job: FolderStatusJobId, progress: JobProgress): string | null {
  const status = jobWorkStatus(progress);
  if (status === "empty") return null;
  const isOpen = status === "notStarted" || status === "inProgress";
  const parts = [
    isOpen ? `${formatGroupedInt(progress.done)} of ${formatGroupedInt(progress.total)}` : null,
    failedCountLabel(progress.failed),
  ].filter((part) => part !== null);
  return parts.length > 0 ? `${UI_TEXT.folderStatusJobNames[job]}: ${parts.join(", ")}` : null;
}

/** Lines for the tooltip and for screen readers. Empty when there is nothing to say. */
export function folderStatusLines(args: FolderStatusTextArgs): string[] {
  const { running, progress, jobs } = args;
  if (jobs.length === 0) return running ? [UI_TEXT.jobRunning] : [];
  const jobLines = jobs.map((job) => {
    const jobProgress = progress?.[job];
    return jobProgress ? jobLine(job, jobProgress) : null;
  });
  return [statusLine(args), ...jobLines.filter((line) => line !== null)];
}
