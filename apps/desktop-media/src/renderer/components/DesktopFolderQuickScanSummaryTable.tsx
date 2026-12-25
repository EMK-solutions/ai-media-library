import type { ReactElement } from "react";
import type { FolderTreeQuickScanBreakdown, FolderTreeQuickScanSubfolderStats } from "../../shared/ipc";
import { folderDisplayNameFromPath, formatGroupedInt } from "../lib/folder-ai-summary-formatters";
import { cn } from "../lib/cn";
import { UI_TEXT } from "../lib/ui-text";
import { QuickScanFolderStatusCell } from "./folder-ai-summary/QuickScanFolderStatusCell";
import {
  SummarySubfoldersBand,
  summaryTableCellClass,
  summaryTableHeadClass,
  summaryTableNumberHeadClass,
} from "./folder-ai-summary/SummaryTableParts";
import { dataTableClass, dataTableFrameClass, dataTableRowClass } from "./ui/data-table";

function OptionalCountCell(props: {
  value: number;
  amber?: boolean;
  noBottomBorder?: boolean;
}): ReactElement {
  const { value, amber, noBottomBorder } = props;
  return (
    <td className={cn(summaryTableCellClass({ last: noBottomBorder, number: true }), amber && "text-warning")}>
      {value === 0 ? null : formatGroupedInt(value)}
    </td>
  );
}

function DataCells(props: {
  stats: FolderTreeQuickScanSubfolderStats;
  noBottomBorder?: boolean;
}): ReactElement {
  const { stats, noBottomBorder } = props;
  const pending = stats.newFileCount + stats.modifiedFileCount;
  return (
    <>
      <QuickScanFolderStatusCell
        foldersWithFolderScanRecord={stats.foldersWithFolderScanRecord}
        foldersWithDirectMediaOnDisk={stats.foldersWithDirectMediaOnDisk}
        pendingNewOrModified={pending}
        noBottomBorder={noBottomBorder}
      />
      <OptionalCountCell value={stats.newFileCount} amber noBottomBorder={noBottomBorder} />
      <OptionalCountCell value={stats.modifiedFileCount} amber noBottomBorder={noBottomBorder} />
      <OptionalCountCell value={stats.deletedFileCount} noBottomBorder={noBottomBorder} />
      <OptionalCountCell value={stats.movedFileCount} noBottomBorder={noBottomBorder} />
      <OptionalCountCell value={stats.foldersWithDirectMediaOnDisk} noBottomBorder={noBottomBorder} />
    </>
  );
}

interface DesktopFolderQuickScanSummaryTableProps {
  folderPath: string;
  breakdown: FolderTreeQuickScanBreakdown;
  hasSubfolders: boolean;
}

export function DesktopFolderQuickScanSummaryTable({
  folderPath,
  breakdown,
  hasSubfolders,
}: DesktopFolderQuickScanSummaryTableProps): ReactElement {
  return (
    <div className="flex flex-col gap-3 pb-10">
      <div className={dataTableFrameClass}>
        <table className={dataTableClass}>
          <thead>
            <tr>
              <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnFolder}</th>
              <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryQuickScanColScanStatus}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderAiSummaryQuickScanColNew}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderAiSummaryQuickScanColModified}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderAiSummaryQuickScanColDeleted}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderAiSummaryQuickScanColMoved}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderAiSummaryQuickScanColMediaFolders}</th>
            </tr>
          </thead>
          <tbody>
            {hasSubfolders && breakdown.subfolders.length > 0 ? (
              <>
                <tr className={dataTableRowClass({ selected: true })}>
                  <td className={summaryTableCellClass({ folder: true })}>
                    {UI_TEXT.folderAiSummaryThisFolder}
                  </td>
                  <DataCells stats={breakdown.selectedTree} />
                </tr>
                <tr className={dataTableRowClass()}>
                  <td className={summaryTableCellClass({ folder: true })}>
                    {UI_TEXT.folderAiSummaryThisFolderDirectOnly}
                  </td>
                  <DataCells stats={breakdown.selectedDirectOnly} />
                </tr>
                <SummarySubfoldersBand colSpan={7} />
                {breakdown.subfolders.map((row, index) => (
                  <tr key={row.folderPath} className={dataTableRowClass()}>
                    <td className={summaryTableCellClass({ last: index === breakdown.subfolders.length - 1, folder: true })}>
                      {row.name}
                    </td>
                    <DataCells
                      stats={row}
                      noBottomBorder={index === breakdown.subfolders.length - 1}
                    />
                  </tr>
                ))}
              </>
            ) : (
              <tr className={dataTableRowClass()}>
                <td className={summaryTableCellClass({ last: true, folder: true })}>{folderDisplayNameFromPath(folderPath)}</td>
                <DataCells stats={breakdown.selectedDirectOnly} noBottomBorder />
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
