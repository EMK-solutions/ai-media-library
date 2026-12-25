import type { ReactElement } from "react";
import type {
  FolderAiCoverageReport,
  FolderGeoMediaCoverage,
  FolderGeoPathLlmCoverage,
} from "../../shared/ipc";
import {
  folderDisplayNameFromPath,
  formatCoveragePercent,
  formatGroupedInt,
  locationDetailsAsPipeline,
} from "../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../lib/ui-text";
import { pipelineWorkStatus, workStatusTextClass } from "../lib/work-status";
import { CellSpinner, TableCellEmDash } from "./desktop-folder-face-summary-table-cells";
import { PipelineStatusCell } from "./DesktopFolderAiPipelineStatusCell";
import {
  SummaryFolderName,
  SummarySubfoldersBand,
  SummaryTableMessages,
  summaryTableCellClass,
  summaryTableHeadClass,
} from "./folder-ai-summary/SummaryTableParts";
import { dataTableClass, dataTableFrameClass, dataTableRowClass } from "./ui/data-table";
import { ProgressBar } from "./ui/progress-bar";

/** The track of the shared bar is not visible on the tint of the first row. */
const TRACK_CLASS = "bg-muted-foreground/25";

interface DesktopFolderGeoSummaryTableProps {
  /** Root folder path; used for single-folder layout label while coverage is loading. */
  folderPath: string;
  selectedWithSubfolders: FolderAiCoverageReport | undefined;
  selectedDirectOnly: FolderAiCoverageReport | undefined;
  subfolders: Array<{ folderPath: string; name: string; coverage: FolderAiCoverageReport | undefined }>;
  streamRowsIncomplete?: boolean;
  streamError?: string | null;
  onOpenFolderSummary?: (folderPath: string) => void;
}

function CoverageRow({
  title,
  doneCount,
  total,
  countClassName,
}: {
  title: string;
  doneCount: number;
  total: number;
  /** Color of the count, the same as the status in the location column. */
  countClassName: string;
}): ReactElement {
  if (total === 0) return <div className="text-muted-foreground">{title} —</div>;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-muted-foreground">
        {title}{" "}
        {doneCount === 0 ? (
          "0"
        ) : (
          <>
            {formatCoveragePercent(doneCount, total)}{" "}
            <span className={countClassName}>({formatGroupedInt(doneCount)})</span>
          </>
        )}
      </div>
      <ProgressBar
        percent={(doneCount / total) * 100}
        label={`${title}: ${UI_TEXT.folderAiSummaryColumnFilesGps}`}
        status="empty"
        className={TRACK_CLASS}
      />
    </div>
  );
}

function FileGpsCoverageCell({
  images,
  videos,
  countClassName,
}: {
  images: FolderGeoMediaCoverage;
  videos: FolderGeoMediaCoverage;
  countClassName: string;
}): ReactElement {
  if (images.total + videos.total === 0) return <TableCellEmDash />;
  return (
    <div className="flex min-w-48 max-w-80 flex-col gap-2">
      <CoverageRow
        title={UI_TEXT.folderAiSummaryColumnImages}
        doneCount={images.withGpsCount}
        total={images.total}
        countClassName={countClassName}
      />
      <CoverageRow
        title={UI_TEXT.folderAiSummaryColumnVideos}
        doneCount={videos.withGpsCount}
        total={videos.total}
        countClassName={countClassName}
      />
    </div>
  );
}

function PathLlmCoverageCell({ detail }: { detail: FolderGeoPathLlmCoverage | undefined }): ReactElement {
  const totalImages = detail?.totalImages ?? 0;
  if (!detail || totalImages === 0) return <TableCellEmDash />;
  const { doneCount, filesWithCountry, filesWithArea, filesWithCity } = detail;
  const hasLocationBreakdown = filesWithCountry + filesWithArea + filesWithCity > 0;
  return (
    <div className="flex min-w-48 max-w-80 flex-col gap-1.5 text-muted-foreground">
      <div>
        {doneCount === 0 ? "0" : `${formatCoveragePercent(doneCount, totalImages)} (${formatGroupedInt(doneCount)})`}
      </div>
      <ProgressBar
        percent={(doneCount / totalImages) * 100}
        label={UI_TEXT.folderAiSummaryColumnPathLlmLocationDetails}
        status="empty"
        className={TRACK_CLASS}
      />
      {hasLocationBreakdown ? (
        <div className="text-xs">
          Files with Country: {formatGroupedInt(filesWithCountry)}, Area: {formatGroupedInt(filesWithArea)}, City:{" "}
          {formatGroupedInt(filesWithCity)}
        </div>
      ) : null}
    </div>
  );
}

function GeoRow({
  label,
  coverage,
  highlighted = false,
  noBottomBorder = false,
  subfolderPath,
  onSubfolderClick,
}: {
  label: string;
  coverage: FolderAiCoverageReport | undefined;
  highlighted?: boolean;
  noBottomBorder?: boolean;
  subfolderPath?: string;
  onSubfolderClick?: (folderPath: string) => void;
}): ReactElement {
  const cellClass = summaryTableCellClass({ last: noBottomBorder });
  const locationPipeline = coverage ? locationDetailsAsPipeline(coverage.geo.locationDetails) : null;
  return (
    <tr className={dataTableRowClass({ selected: highlighted })}>
      <td className={summaryTableCellClass({ last: noBottomBorder, folder: true })}>
        <SummaryFolderName label={label} folderPath={subfolderPath} onOpen={onSubfolderClick} />
      </td>
      <td className={cellClass}>
        {locationPipeline ? <PipelineStatusCell pipeline={locationPipeline} /> : <CellSpinner />}
      </td>
      <td className={cellClass}>
        {coverage && locationPipeline ? (
          <FileGpsCoverageCell
            images={coverage.geo.images}
            videos={coverage.geo.videos}
            countClassName={workStatusTextClass(pipelineWorkStatus(locationPipeline))}
          />
        ) : (
          <CellSpinner />
        )}
      </td>
      <td className={cellClass}>
        {coverage ? <PathLlmCoverageCell detail={coverage.geo.pathLlmLocationDetails} /> : <CellSpinner />}
      </td>
    </tr>
  );
}

export function DesktopFolderGeoSummaryTable({
  folderPath,
  selectedWithSubfolders,
  selectedDirectOnly,
  subfolders,
  streamRowsIncomplete = false,
  streamError = null,
  onOpenFolderSummary,
}: DesktopFolderGeoSummaryTableProps): ReactElement {
  const hasSubfolders = subfolders.length > 0;
  return (
    <div className="flex flex-col gap-3 pb-10">
      <SummaryTableMessages
        error={streamError}
        computingText={streamRowsIncomplete ? UI_TEXT.folderAiPipelineTableComputing : null}
      />

      <div className={dataTableFrameClass}>
      <table className={dataTableClass}>
        <thead>
          <tr>
            <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnFolder}</th>
            <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnLocationDetails}</th>
            <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnFilesGps}</th>
            <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnPathLlmLocationDetails}</th>
          </tr>
        </thead>
        <tbody>
          {hasSubfolders ? (
            <>
              <GeoRow label={UI_TEXT.folderAiSummaryThisFolder} coverage={selectedWithSubfolders} highlighted />
              <GeoRow label={UI_TEXT.folderAiSummaryThisFolderDirectOnly} coverage={selectedDirectOnly} />
              <SummarySubfoldersBand colSpan={4} />
              {subfolders.map((row) => (
                <GeoRow
                  key={row.folderPath}
                  label={row.name}
                  coverage={row.coverage}
                  noBottomBorder={row.folderPath === subfolders[subfolders.length - 1]?.folderPath}
                  subfolderPath={row.folderPath}
                  onSubfolderClick={onOpenFolderSummary}
                />
              ))}
            </>
          ) : (
            <GeoRow
              label={folderDisplayNameFromPath(selectedDirectOnly?.folderPath ?? folderPath)}
              coverage={selectedDirectOnly}
              highlighted
              noBottomBorder
            />
          )}
        </tbody>
      </table>
      </div>
    </div>
  );
}
