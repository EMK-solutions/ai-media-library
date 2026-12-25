import { useMemo, useState, type ReactElement } from "react";
import type { LucideIcon } from "lucide-react";
import { Files, FolderOpen, HardDrive, Percent } from "lucide-react";
import type { DuplicateFolderSummary } from "../../lib/duplicate-files-folder-aggregate";
import { totalDuplicatePathsInSummaries } from "../../lib/duplicate-files-folder-aggregate";
import { cn } from "../../lib/cn";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { comparableFilePath } from "../../lib/media-metadata-lookup";
import {
  formatDuplicateShareInScanScopePercent,
  formatFolderTableDuplicateSize,
  formatStorageSizeForDuplicateMetricCards,
} from "../../lib/duplicate-files-metric-formatters";
import {
  DUPLICATE_FILES_TITLE_INSIDE_FLAT,
  DUPLICATE_FILES_TITLE_INSIDE_TREE,
  DUPLICATE_FILES_TITLE_OUTSIDE_FLAT,
  DUPLICATE_FILES_TITLE_OUTSIDE_TREE,
} from "../../lib/duplicate-files-ui-copy";
import {
  dataTableCellClass,
  dataTableClass,
  dataTableFrameClass,
  dataTableHeadCellClass,
  dataTableNumberClass,
  dataTableRowClass,
} from "../ui/data-table";
import { PendingSpinner } from "../folder-ai-summary/SummaryStatusPrimitives";

type FolderTableSortColumn = "duplicates" | "size";

/** Which duplicate-folder table the user picked a row from (outside vs. inside the scan tree on disk). */
export type DuplicateFolderPickRegion = "outside" | "inside";

function folderMediaCountLookup(
  folderPath: string,
  counts: Record<string, number>,
): number {
  const direct = counts[folderPath];
  if (typeof direct === "number") {
    return direct;
  }
  const key = comparableFilePath(folderPath).toLowerCase();
  for (const [k, v] of Object.entries(counts)) {
    if (comparableFilePath(k).toLowerCase() === key) {
      return v;
    }
  }
  return 0;
}

function DuplicateMetricCard({
  icon: Icon,
  label,
  primaryText,
  loading = false,
}: {
  icon: LucideIcon;
  label: string;
  primaryText: string;
  loading?: boolean;
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-1 basis-40 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <Icon size={56} className="shrink-0 text-foreground" aria-hidden="true" />
      <div className="min-w-0">
        <p className="m-0 text-xs text-muted-foreground">{label}</p>
        <p className="m-0 flex h-6 min-w-0 items-center text-base font-semibold tabular-nums">
          {loading ? <PendingSpinner className="size-4" aria-hidden="true" /> : <span className="truncate">{primaryText}</span>}
        </p>
      </div>
    </div>
  );
}

function DuplicateFolderGroupTable({
  summaries,
  folderMediaCounts,
  region,
  onSelectFolder,
}: {
  summaries: DuplicateFolderSummary[];
  folderMediaCounts: Record<string, number>;
  region: DuplicateFolderPickRegion;
  onSelectFolder: (folderPath: string, region: DuplicateFolderPickRegion) => void;
}): ReactElement {
  const [sortColumn, setSortColumn] = useState<FolderTableSortColumn>("duplicates");

  const sortedSummaries = useMemo(() => {
    const copy = [...summaries];
    const tie = (a: DuplicateFolderSummary, b: DuplicateFolderSummary): number =>
      a.folderPath.localeCompare(b.folderPath);
    if (sortColumn === "duplicates") {
      copy.sort((a, b) => {
        const d = b.duplicatePathCount - a.duplicatePathCount;
        return d !== 0 ? d : tie(a, b);
      });
    } else {
      copy.sort((a, b) => {
        const d = b.duplicateBytesTotal - a.duplicateBytesTotal;
        return d !== 0 ? d : tie(a, b);
      });
    }
    return copy;
  }, [summaries, sortColumn]);

  const sortableHeaderClass = (active: boolean): string =>
    cn(
      "border-0 p-0 hover:bg-transparent",
      active ? "font-semibold text-primary" : "font-medium text-muted-foreground hover:text-foreground",
    );

  return (
    <div className={dataTableFrameClass}>
      <table className={cn(dataTableClass, "table-fixed")}>
        <colgroup>
          <col className="min-w-0" />
          <col className="w-[7.5rem]" />
          <col className="w-[7.5rem]" />
          <col className="w-[7.5rem]" />
        </colgroup>
        <thead>
          <tr>
            <th className={dataTableHeadCellClass}>Folder</th>
            <th
              className={cn(dataTableHeadCellClass, dataTableNumberClass)}
              title="Share of catalog items in this folder (direct children only)"
            >
              % of folder
            </th>
            <th className={cn(dataTableHeadCellClass, dataTableNumberClass)}>
              <button
                type="button"
                className={sortableHeaderClass(sortColumn === "duplicates")}
                aria-label="Sort by duplicate count, highest first"
                aria-sort={sortColumn === "duplicates" ? "descending" : undefined}
                onClick={() => setSortColumn("duplicates")}
              >
                Duplicates
              </button>
            </th>
            <th className={cn(dataTableHeadCellClass, dataTableNumberClass)}>
              <button
                type="button"
                className={sortableHeaderClass(sortColumn === "size")}
                aria-label="Sort by total duplicate size in folder, largest first"
                aria-sort={sortColumn === "size" ? "descending" : undefined}
                onClick={() => setSortColumn("size")}
              >
                Size
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedSummaries.map((row) => {
            const totalInFolder = folderMediaCountLookup(row.folderPath, folderMediaCounts);
            const pctOfFolder =
              totalInFolder > 0 ? (Math.round((1000 * row.duplicatePathCount) / totalInFolder) / 10).toFixed(1) : null;
            return (
              <tr
                key={row.folderPath}
                className={cn(
                  dataTableRowClass(),
                  "cursor-pointer last:[&>td]:border-b-0 focus-visible:-outline-offset-2",
                )}
                onClick={() => onSelectFolder(row.folderPath, region)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectFolder(row.folderPath, region);
                  }
                }}
                tabIndex={0}
                role="button"
              >
                <td className={dataTableCellClass}>
                  <div className="flex min-w-0 items-start gap-2">
                    <FolderOpen size={16} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="break-all" title={row.folderPath}>
                      {row.folderPath}
                    </span>
                  </div>
                </td>
                <td className={cn(dataTableCellClass, dataTableNumberClass, "text-muted-foreground")}>
                  {pctOfFolder !== null ? `${pctOfFolder}%` : "—"}
                </td>
                <td className={cn(dataTableCellClass, dataTableNumberClass)}>{row.duplicatePathCount}</td>
                <td className={cn(dataTableCellClass, dataTableNumberClass, "text-muted-foreground")}>
                  {formatFolderTableDuplicateSize(row.duplicateBytesTotal)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DuplicateFolderSection({
  sectionTitle,
  scopedFilesWithDupInScope,
  selectionScopeMediaCount,
  bytesTotal,
  summaries,
  folderMediaCounts,
  region,
  onSelectFolder,
}: {
  sectionTitle: string;
  scopedFilesWithDupInScope: number;
  selectionScopeMediaCount: number | null;
  bytesTotal: number;
  summaries: DuplicateFolderSummary[];
  folderMediaCounts: Record<string, number>;
  region: DuplicateFolderPickRegion;
  onSelectFolder: (folderPath: string, region: DuplicateFolderPickRegion) => void;
}): ReactElement {
  const dupPct = formatDuplicateShareInScanScopePercent(scopedFilesWithDupInScope, selectionScopeMediaCount);
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">{sectionTitle}</h2>
      <div className="flex flex-wrap gap-3">
        <DuplicateMetricCard icon={Percent} label="Duplicates" primaryText={dupPct.primaryText} loading={dupPct.loading} />
        <DuplicateMetricCard icon={Files} label="Files" primaryText={formatGroupedInt(scopedFilesWithDupInScope)} />
        <DuplicateMetricCard icon={HardDrive} label="Size" primaryText={formatStorageSizeForDuplicateMetricCards(bytesTotal)} />
      </div>
      <DuplicateFolderGroupTable
        summaries={summaries}
        folderMediaCounts={folderMediaCounts}
        region={region}
        onSelectFolder={onSelectFolder}
      />
    </section>
  );
}

function DuplicateFolderSectionLoadingSkeleton({ sectionTitle }: { sectionTitle: string }): ReactElement {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">{sectionTitle}</h2>
      <div className="flex flex-wrap gap-3">
        <DuplicateMetricCard icon={Percent} label="Duplicates" primaryText="" loading />
        <DuplicateMetricCard icon={Files} label="Files" primaryText="" loading />
        <DuplicateMetricCard icon={HardDrive} label="Size" primaryText="" loading />
      </div>
    </section>
  );
}

/**
 * Placeholder for the by-folder duplicate overview while the catalog scan pipeline runs.
 */
export function DuplicateFilesByFolderLoadingPanel(): ReactElement {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <DuplicateFolderSectionLoadingSkeleton sectionTitle={DUPLICATE_FILES_TITLE_OUTSIDE_TREE} />
      <DuplicateFolderSectionLoadingSkeleton sectionTitle={DUPLICATE_FILES_TITLE_INSIDE_TREE} />
      <p className="text-sm text-muted-foreground">
        Results appear here when the scan finishes. Progress stays in Background operations.
      </p>
    </div>
  );
}

export function DuplicateFilesByFolderPanel({
  outsideSummaries,
  insideSummaries,
  folderMediaCounts,
  hasSelectionSubfolders,
  onSelectFolder,
  selectionScopeMediaCount,
  scopedWithDuplicateOutsideCount,
  outsideDuplicateBytesTotal,
  scopedWithDuplicateInsideCount,
  insideDuplicateBytesTotal,
}: {
  outsideSummaries: DuplicateFolderSummary[];
  insideSummaries: DuplicateFolderSummary[];
  folderMediaCounts: Record<string, number>;
  hasSelectionSubfolders: boolean;
  onSelectFolder: (folderPath: string, region: DuplicateFolderPickRegion) => void;
  selectionScopeMediaCount: number | null;
  scopedWithDuplicateOutsideCount: number;
  outsideDuplicateBytesTotal: number;
  scopedWithDuplicateInsideCount: number;
  insideDuplicateBytesTotal: number;
}): ReactElement {
  const titleOutside = hasSelectionSubfolders ? DUPLICATE_FILES_TITLE_OUTSIDE_TREE : DUPLICATE_FILES_TITLE_OUTSIDE_FLAT;
  const titleInside = hasSelectionSubfolders ? DUPLICATE_FILES_TITLE_INSIDE_TREE : DUPLICATE_FILES_TITLE_INSIDE_FLAT;

  const outsidePathTotal = totalDuplicatePathsInSummaries(outsideSummaries);
  const insidePathTotal = totalDuplicatePathsInSummaries(insideSummaries);
  const showInsideSectionFirst = insidePathTotal > outsidePathTotal;

  if (outsideSummaries.length === 0 && insideSummaries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No duplicate paths were found in the catalog column — nothing to group by folder.
      </p>
    );
  }

  const outsideSection =
    outsideSummaries.length > 0 ? (
      <DuplicateFolderSection
        sectionTitle={titleOutside}
        scopedFilesWithDupInScope={scopedWithDuplicateOutsideCount}
        selectionScopeMediaCount={selectionScopeMediaCount}
        bytesTotal={outsideDuplicateBytesTotal}
        summaries={outsideSummaries}
        folderMediaCounts={folderMediaCounts}
        region="outside"
        onSelectFolder={onSelectFolder}
      />
    ) : null;

  const insideSection =
    insideSummaries.length > 0 ? (
      <DuplicateFolderSection
        sectionTitle={titleInside}
        scopedFilesWithDupInScope={scopedWithDuplicateInsideCount}
        selectionScopeMediaCount={selectionScopeMediaCount}
        bytesTotal={insideDuplicateBytesTotal}
        summaries={insideSummaries}
        folderMediaCounts={folderMediaCounts}
        region="inside"
        onSelectFolder={onSelectFolder}
      />
    ) : null;

  return (
    <div className="space-y-6">
      {showInsideSectionFirst ? (
        <>
          {insideSection}
          {outsideSection}
        </>
      ) : (
        <>
          {outsideSection}
          {insideSection}
        </>
      )}

      <p className="text-sm text-muted-foreground">
        Click a folder row to switch to <strong className="text-foreground">By file</strong> filtered to files in that
        directory (scoped items or duplicate paths stored there).
      </p>
    </div>
  );
}
