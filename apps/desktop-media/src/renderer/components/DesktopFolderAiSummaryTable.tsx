import type { ReactElement } from "react";
import { Eye } from "lucide-react";
import type { FolderAiCoverageReport, FolderAiPipelineKind } from "../../shared/ipc";
import { folderDisplayNameFromPath, formatGroupedInt } from "../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../lib/ui-text";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";
import { CellSpinner } from "./desktop-folder-face-summary-table-cells";
import { PipelineStatusCell } from "./DesktopFolderAiPipelineStatusCell";
import {
  SummaryFolderName,
  SummarySubfoldersBand,
  SummaryTableMessages,
  summaryTableCellClass,
  summaryTableHeadClass,
  summaryTableNumberHeadClass,
} from "./folder-ai-summary/SummaryTableParts";
import { buttonClass } from "./ui/button-class";
import { dataTableClass, dataTableFrameClass, dataTableRowClass } from "./ui/data-table";

/** Columns after the folder name. */
const PENDING_COLUMNS = ["images", "semantic", "face", "photo", "rotation"] as const;

interface SummaryRowProps {
  label: string;
  coverage: FolderAiCoverageReport | undefined;
  highlighted?: boolean;
  noBottomBorder?: boolean;
  showPipelineActions?: boolean;
  onRunPipeline?: (pipeline: SummaryPipelineKind) => void;
  actionPendingPipeline?: SummaryPipelineKind | null;
  subfolderPath?: string;
  onSubfolderClick?: (folderPath: string) => void;
  onOpenFailedList?: (
    folderPath: string,
    pipeline: FolderAiPipelineKind,
    recursive: boolean,
    folderLabel: string,
  ) => void;
  onOpenWronglyRotatedImages?: (folderPath: string) => void;
}

function SummaryRow({
  label,
  coverage,
  highlighted = false,
  noBottomBorder = false,
  showPipelineActions = false,
  onRunPipeline,
  actionPendingPipeline,
  subfolderPath,
  onSubfolderClick,
  onOpenFailedList,
  onOpenWronglyRotatedImages,
}: SummaryRowProps): ReactElement {
  const folderCell = (
    <td className={summaryTableCellClass({ last: noBottomBorder, folder: true })}>
      <SummaryFolderName label={label} folderPath={subfolderPath} onOpen={onSubfolderClick} />
    </td>
  );
  const cellClass = summaryTableCellClass({ last: noBottomBorder });

  if (!coverage) {
    return (
      <tr className={dataTableRowClass({ selected: highlighted })}>
        {folderCell}
        {PENDING_COLUMNS.map((column) => (
          <td key={column} className={cellClass}>
            <CellSpinner />
          </td>
        ))}
      </tr>
    );
  }

  const failedHandler = (pipeline: FolderAiPipelineKind): (() => void) | undefined =>
    onOpenFailedList
      ? () => onOpenFailedList(coverage.folderPath, pipeline, coverage.recursive, label)
      : undefined;

  const wronglyRotatedCount = coverage.rotation.issueCount ?? 0;

  return (
    <tr className={dataTableRowClass({ selected: highlighted })}>
      {folderCell}
      <td className={summaryTableCellClass({ last: noBottomBorder, number: true })}>
        {formatGroupedInt(coverage.totalImages)}
      </td>
      <td className={cellClass}>
        <PipelineStatusCell
          pipeline={coverage.semantic}
          actionPipeline={showPipelineActions ? "semantic" : undefined}
          onRunPipeline={onRunPipeline}
          actionPending={actionPendingPipeline === "semantic"}
          onOpenFailedList={coverage.semantic.failedCount > 0 ? failedHandler("semantic") : undefined}
        />
      </td>
      <td className={cellClass}>
        <PipelineStatusCell
          pipeline={coverage.face}
          actionPipeline={showPipelineActions ? "face" : undefined}
          onRunPipeline={onRunPipeline}
          actionPending={actionPendingPipeline === "face"}
          onOpenFailedList={coverage.face.failedCount > 0 ? failedHandler("face") : undefined}
        />
      </td>
      <td className={cellClass}>
        <PipelineStatusCell
          pipeline={coverage.photo}
          actionPipeline={showPipelineActions ? "photo" : undefined}
          onRunPipeline={onRunPipeline}
          actionPending={actionPendingPipeline === "photo"}
          onOpenFailedList={coverage.photo.failedCount > 0 ? failedHandler("photo") : undefined}
        />
      </td>
      <td className={cellClass}>
        <PipelineStatusCell
          pipeline={coverage.rotation}
          actionPipeline={showPipelineActions ? "rotation" : undefined}
          onRunPipeline={onRunPipeline}
          actionPending={actionPendingPipeline === "rotation"}
          belowStatus={
            wronglyRotatedCount > 0 ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-foreground">
                <span>
                  {UI_TEXT.folderAiSummaryWronglyRotatedCountPrefix}: {formatGroupedInt(wronglyRotatedCount)}
                </span>
                {onOpenWronglyRotatedImages ? (
                  <button
                    type="button"
                    className={buttonClass({ variant: "ghost", size: "iconSm" })}
                    title={UI_TEXT.folderAiSummaryRotationReviewOpen}
                    aria-label={`${UI_TEXT.folderAiSummaryRotationReviewOpen}: ${label}`}
                    onClick={() => onOpenWronglyRotatedImages(coverage.folderPath)}
                  >
                    <Eye size={14} aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            ) : null
          }
        />
      </td>
    </tr>
  );
}

interface DesktopFolderAiSummaryTableProps {
  folderPath: string;
  selectedWithSubfolders: FolderAiCoverageReport | undefined;
  selectedDirectOnly: FolderAiCoverageReport | undefined;
  subfolders: Array<{ folderPath: string; name: string; coverage: FolderAiCoverageReport | undefined }>;
  /** When true, shows a banner while coverage rows are still streaming in. */
  streamRowsIncomplete?: boolean;
  streamError?: string | null;
  onRunPipeline: (pipeline: SummaryPipelineKind) => void;
  actionPendingPipeline: SummaryPipelineKind | null;
  onOpenFolderSummary?: (folderPath: string) => void;
  onOpenFailedList: (
    folderPath: string,
    pipeline: FolderAiPipelineKind,
    recursive: boolean,
    folderLabel: string,
  ) => void;
  onOpenWronglyRotatedImages?: (folderPath: string) => void;
}

export function DesktopFolderAiSummaryTable({
  folderPath,
  selectedWithSubfolders,
  selectedDirectOnly,
  subfolders,
  streamRowsIncomplete = false,
  streamError = null,
  onRunPipeline,
  actionPendingPipeline,
  onOpenFolderSummary,
  onOpenFailedList,
  onOpenWronglyRotatedImages,
}: DesktopFolderAiSummaryTableProps): ReactElement {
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
            <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderAiSummaryColumnImages}</th>
            <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnSemantic}</th>
            <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnFace}</th>
            <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnPhoto}</th>
            <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnRotationAnalysis}</th>
          </tr>
        </thead>
        <tbody>
          {subfolders.length > 0 ? (
            <>
              <SummaryRow
                label={UI_TEXT.folderAiSummaryThisFolder}
                coverage={selectedWithSubfolders}
                highlighted
                onRunPipeline={onRunPipeline}
                actionPendingPipeline={actionPendingPipeline}
                onOpenFailedList={onOpenFailedList}
                onOpenWronglyRotatedImages={onOpenWronglyRotatedImages}
              />
              <SummaryRow
                label={UI_TEXT.folderAiSummaryThisFolderDirectOnly}
                coverage={selectedDirectOnly}
                showPipelineActions
                onRunPipeline={onRunPipeline}
                actionPendingPipeline={actionPendingPipeline}
                onOpenFailedList={onOpenFailedList}
                onOpenWronglyRotatedImages={onOpenWronglyRotatedImages}
              />
              <SummarySubfoldersBand colSpan={6} />
              {subfolders.map((row) => (
                <SummaryRow
                  key={row.folderPath}
                  label={row.name}
                  coverage={row.coverage}
                  noBottomBorder={row.folderPath === subfolders[subfolders.length - 1]?.folderPath}
                  subfolderPath={row.folderPath}
                  onSubfolderClick={onOpenFolderSummary}
                  onOpenFailedList={onOpenFailedList}
                  onOpenWronglyRotatedImages={onOpenWronglyRotatedImages}
                />
              ))}
            </>
          ) : (
            <SummaryRow
              label={folderDisplayNameFromPath(folderPath)}
              coverage={selectedDirectOnly}
              highlighted
              noBottomBorder
              onOpenFailedList={onOpenFailedList}
              onOpenWronglyRotatedImages={onOpenWronglyRotatedImages}
            />
          )}
        </tbody>
      </table>
      </div>
    </div>
  );
}
