import { useEffect, useState, type ReactElement } from "react";
import type {
  FolderAiCoverageReport,
  FolderAiPipelineKind,
  FolderFaceSummary,
  FolderFaceSummaryStreamRowSpec,
} from "../../shared/ipc";
import { FOLDER_FACE_SUMMARY_STREAM_ROW_IDS, FOLDER_FACE_SUMMARY_SUBFOLDER_ROW_PREFIX } from "../../shared/ipc";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";
import { UI_TEXT } from "../lib/ui-text";
import { FaceSummaryRow } from "./desktop-folder-face-summary-table-row";
import {
  SummarySubfoldersBand,
  SummaryTableMessages,
  summaryTableHeadClass,
  summaryTableNumberHeadClass,
} from "./folder-ai-summary/SummaryTableParts";
import { dataTableClass, dataTableFrameClass } from "./ui/data-table";

export interface DesktopFolderFaceSummaryTableProps {
  rootFolderPath: string;
  rowSpecs: FolderFaceSummaryStreamRowSpec[];
  summariesByRowId: Record<string, FolderFaceSummary>;
  coverageByRowId: Record<string, FolderAiCoverageReport>;
  allDone: boolean;
  streamError: string | null;
  onOpenFolderSummary?: (folderPath: string) => void;
  onOpenFailedList?: (
    folderPath: string,
    pipeline: FolderAiPipelineKind,
    recursive: boolean,
    folderLabel: string,
  ) => void;
  onRunPipeline?: (pipeline: SummaryPipelineKind) => void;
  actionPendingPipeline?: SummaryPipelineKind | null;
  subfoldersLoading?: boolean;
  onRequestSubfolders?: () => void;
}

export function DesktopFolderFaceSummaryTable({
  rootFolderPath,
  rowSpecs,
  summariesByRowId,
  coverageByRowId,
  allDone,
  streamError,
  onOpenFolderSummary,
  onOpenFailedList,
  onRunPipeline,
  actionPendingPipeline,
  subfoldersLoading = false,
  onRequestSubfolders,
}: DesktopFolderFaceSummaryTableProps): ReactElement {
  const [subfoldersOpen, setSubfoldersOpen] = useState(false);
  useEffect(() => {
    setSubfoldersOpen(false);
  }, [rootFolderPath]);
  const singleFolderLayout =
    rowSpecs.length === 1 && rowSpecs[0]?.rowId === FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.singleFolder;
  const treeLayout = !singleFolderLayout && rowSpecs.length > 0;
  const subfolderSpecs = rowSpecs.filter((spec) => spec.rowId.startsWith(FOLDER_FACE_SUMMARY_SUBFOLDER_ROW_PREFIX));

  function toggleSubfolders(): void {
    setSubfoldersOpen((open) => {
      const next = !open;
      if (next) onRequestSubfolders?.();
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3 pb-10">
      <SummaryTableMessages
        error={streamError}
        computingText={rowSpecs.length > 0 && !allDone ? UI_TEXT.folderFaceTableComputing : null}
      />

      <div className={dataTableFrameClass}>
        <table className={dataTableClass}>
          <thead>
            <tr>
              <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnFolder}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderFaceTableColumnMedia}</th>
              <th className={summaryTableHeadClass}>
                <div className="flex flex-col gap-0.5 whitespace-nowrap">
                  <span>{UI_TEXT.folderFaceTableColumnFaceDetectionLine1}</span>
                  <span>{UI_TEXT.folderFaceTableColumnFaceDetectionLine2}</span>
                </div>
              </th>
              <th className={summaryTableNumberHeadClass}>
                <div className="flex flex-col gap-0.5 whitespace-nowrap">
                  <span title={UI_TEXT.folderFaceTableTaggedHelp}>{UI_TEXT.folderFaceTableColumnFacesTaggedLine1}</span>
                  <span>{UI_TEXT.folderFaceTableColumnFacesTaggedLine2}</span>
                </div>
              </th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderFaceTableColumnSuggestedMatches}</th>
              <th className={summaryTableHeadClass}>{UI_TEXT.folderFaceTableColumnPeoplePerImage}</th>
            </tr>
          </thead>
          <tbody>
            {singleFolderLayout && rowSpecs[0] ? (
              <FaceSummaryRow
                rootFolderPath={rootFolderPath}
                spec={rowSpecs[0]}
                summary={summariesByRowId[rowSpecs[0].rowId]}
                coverage={coverageByRowId[rowSpecs[0].rowId]}
                highlighted
                noBottomBorder
                onOpenFolderSummary={onOpenFolderSummary}
                onOpenFailedList={onOpenFailedList}
                onRunPipeline={onRunPipeline}
                actionPendingPipeline={actionPendingPipeline}
              />
            ) : null}

            {treeLayout ? (
              <>
                {rowSpecs
                  .filter((s) => s.rowId === FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedRecursive)
                  .map((spec) => (
                    <FaceSummaryRow
                      key={spec.rowId}
                      rootFolderPath={rootFolderPath}
                      spec={spec}
                      summary={summariesByRowId[spec.rowId]}
                      coverage={coverageByRowId[spec.rowId]}
                      highlighted
                      onOpenFolderSummary={onOpenFolderSummary}
                      onOpenFailedList={onOpenFailedList}
                      onRunPipeline={onRunPipeline}
                      actionPendingPipeline={actionPendingPipeline}
                    />
                  ))}
                {rowSpecs
                  .filter((s) => s.rowId === FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedDirect)
                  .map((spec) => (
                    <FaceSummaryRow
                      key={spec.rowId}
                      rootFolderPath={rootFolderPath}
                      spec={spec}
                      summary={summariesByRowId[spec.rowId]}
                      coverage={coverageByRowId[spec.rowId]}
                      onOpenFolderSummary={onOpenFolderSummary}
                      onOpenFailedList={onOpenFailedList}
                      onRunPipeline={onRunPipeline}
                      actionPendingPipeline={actionPendingPipeline}
                    />
                  ))}
                {subfolderSpecs.length > 0 ? (
                  <SummarySubfoldersBand
                    colSpan={6}
                    open={subfoldersOpen}
                    loading={subfoldersLoading}
                    onToggle={toggleSubfolders}
                  />
                ) : null}
                {subfoldersOpen
                  ? subfolderSpecs.map((spec, index) => (
                      <FaceSummaryRow
                        key={spec.rowId}
                        rootFolderPath={rootFolderPath}
                        spec={spec}
                        summary={summariesByRowId[spec.rowId]}
                        coverage={coverageByRowId[spec.rowId]}
                        noBottomBorder={index === subfolderSpecs.length - 1}
                        onOpenFolderSummary={onOpenFolderSummary}
                        onOpenFailedList={onOpenFailedList}
                        onRunPipeline={onRunPipeline}
                        actionPendingPipeline={actionPendingPipeline}
                      />
                    ))
                  : null}
              </>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
