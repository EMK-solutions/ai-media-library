import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "../../lib/cn";
import { UI_TEXT } from "../../lib/ui-text";
import {
  dataTableCellClass,
  dataTableHeadCellClass,
  dataTableNumberClass,
  dataTableStickyHeadCellClass,
} from "../ui/data-table";
import { Notice } from "../ui/notice";
import { dashboardPaneWidthClass } from "./dashboard-pane-width";
import { PendingSpinner } from "./SummaryStatusPrimitives";

/** Classes of the dashboard tables. `last` leaves out the line under the last row of a table. */
export const summaryTableHeadClass = dataTableStickyHeadCellClass;
export const summaryTableNumberHeadClass = cn(dataTableStickyHeadCellClass, "text-right");

export function summaryTableCellClass(options: { last?: boolean; number?: boolean; folder?: boolean }): string {
  return cn(
    dataTableCellClass,
    options.last && "border-b-0",
    options.number && dataTableNumberClass,
    options.folder && "min-w-36 max-w-72 font-medium [overflow-wrap:anywhere]",
  );
}

/** Folder name, as a link to the dashboard of that folder when there is one to open. */
export function SummaryFolderName({
  label,
  folderPath,
  onOpen,
}: {
  label: string;
  folderPath?: string;
  onOpen?: (folderPath: string) => void;
}): ReactElement {
  if (!folderPath || !onOpen) return <>{label}</>;
  return (
    <button
      type="button"
      className="border-0 bg-transparent p-0 text-left font-medium text-primary underline decoration-primary/45 underline-offset-2 hover:bg-transparent hover:decoration-primary"
      onClick={() => onOpen(folderPath)}
      title={UI_TEXT.folderAiAnalysisSummary}
      aria-label={`${UI_TEXT.folderAiAnalysisSummary}: ${label}`}
    >
      {label}
    </button>
  );
}

/** Row above the subfolders. With `onToggle` it opens and closes them. */
export function SummarySubfoldersBand({
  colSpan,
  open = true,
  loading = false,
  onToggle,
}: {
  colSpan: number;
  open?: boolean;
  loading?: boolean;
  onToggle?: () => void;
}): ReactElement {
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <tr>
      <td className={cn(dataTableHeadCellClass, "pt-5 text-xs font-semibold")} colSpan={colSpan}>
        {onToggle ? (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-semibold hover:bg-transparent hover:text-foreground"
            aria-expanded={open}
            onClick={onToggle}
          >
            <Chevron size={14} aria-hidden="true" />
            {UI_TEXT.folderAiSummarySubfolders}
            {open && loading ? <PendingSpinner className="size-3.5" /> : null}
          </button>
        ) : (
          UI_TEXT.folderAiSummarySubfolders
        )}
      </td>
    </tr>
  );
}

/** Messages above a table whose rows arrive one by one. */
export function SummaryTableMessages({
  error,
  computingText,
}: {
  error: string | null;
  /** Set while rows are still missing. */
  computingText: string | null;
}): ReactElement {
  return (
    <>
      {error ? (
        <Notice tone="failed" className={dashboardPaneWidthClass}>
          {error}
        </Notice>
      ) : null}
      {computingText ? (
        <div
          className={cn("flex items-center gap-2 text-sm text-muted-foreground", dashboardPaneWidthClass)}
          aria-live="polite"
        >
          <PendingSpinner className="size-4 shrink-0" />
          <span>{computingText}</span>
        </div>
      ) : null}
    </>
  );
}
