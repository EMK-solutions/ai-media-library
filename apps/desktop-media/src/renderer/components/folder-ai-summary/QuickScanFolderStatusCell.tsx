import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "../../lib/cn";
import { formatPartialPercent } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import { workStatusLabel, workStatusTextClass, type WorkStatus } from "../../lib/work-status";
import { folderScanWorkStatus } from "./summary-card-formatters";
import { summaryTableCellClass } from "./SummaryTableParts";

function statusTitle(status: WorkStatus): string {
  if (status === "done") return UI_TEXT.folderAiSummaryStatusDone;
  if (status === "empty" || status === "notStarted") return UI_TEXT.folderAiSummaryStatusNotDone;
  return UI_TEXT.folderAiSummaryStatusPartial;
}

export function QuickScanFolderStatusCell({
  foldersWithFolderScanRecord: done,
  foldersWithDirectMediaOnDisk: total,
  pendingNewOrModified,
  noBottomBorder,
}: {
  foldersWithFolderScanRecord: number;
  foldersWithDirectMediaOnDisk: number;
  pendingNewOrModified: number;
  noBottomBorder?: boolean;
}): ReactElement {
  const status = folderScanWorkStatus({
    loading: false,
    hasQuickScan: total > 0,
    filesCovered: done,
    filesMissingFullScan: Math.max(total - done, 0),
    addedChanged: pendingNewOrModified,
    scanIsOutdated: false,
  });
  const partial = formatPartialPercent(done, total);
  // Changed files are left, so 100% would be wrong.
  const percent = pendingNewOrModified > 0 && partial === "100%" ? "99%" : partial;
  const showPercent = status === "inProgress" || status === "attention";
  return (
    <td className={summaryTableCellClass({ last: noBottomBorder })} title={statusTitle(status)}>
      <span className={cn("inline-flex items-center gap-1 whitespace-nowrap", workStatusTextClass(status))}>
        {status === "done" ? <Check size={16} aria-hidden="true" /> : null}
        {showPercent ? percent : workStatusLabel(status)}
      </span>
    </td>
  );
}
