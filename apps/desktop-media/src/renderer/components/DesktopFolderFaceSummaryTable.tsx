import { ChevronDown, ChevronRight } from "lucide-react";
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
import { PendingSpinner } from "./folder-ai-summary/SummaryStatusPrimitives";

/** `top` from `--folder-ai-sticky-stack-offset` (set on Folder AI summary page root). -1px closes subpixel bleed above thead. */
const headerClass =
  "sticky z-[2] border-b border-border bg-[#151d2e] px-3 py-2.5 text-left text-sm font-semibold tracking-wide text-foreground shadow-[0_1px_0_#2a3040] [top:calc(var(--folder-ai-sticky-stack-offset,88px)_-_1px)]";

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
      {streamError ? <p className="m-0 text-sm text-red-400">{streamError}</p> : null}
      {rowSpecs.length > 0 && !allDone ? (
        <div
          className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm text-muted-foreground"
          aria-live="polite"
        >
          <PendingSpinner className="h-4 w-4 shrink-0" />
          <span>{UI_TEXT.folderFaceTableComputing}</span>
        </div>
      ) : null}

      <div className="min-w-fit overflow-clip rounded-[10px] border border-border bg-card">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr>
              <th className={headerClass}>{UI_TEXT.folderAiSummaryColumnFolder}</th>
              <th className={headerClass}>{UI_TEXT.folderFaceTableColumnMedia}</th>
              <th className={headerClass}>
                <div className="flex flex-col gap-0.5">
                  <span>{UI_TEXT.folderFaceTableColumnFaceDetectionLine1}</span>
                  <span>{UI_TEXT.folderFaceTableColumnFaceDetectionLine2}</span>
                </div>
              </th>
              <th className={headerClass}>
                <div className="flex flex-col gap-0.5">
                  <span title={UI_TEXT.folderFaceTableTaggedHelp}>{UI_TEXT.folderFaceTableColumnFacesTaggedLine1}</span>
                  <span>{UI_TEXT.folderFaceTableColumnFacesTaggedLine2}</span>
                </div>
              </th>
              <th className={headerClass}>{UI_TEXT.folderFaceTableColumnSuggestedMatches}</th>
              <th className={headerClass}>{UI_TEXT.folderFaceTableColumnPeoplePerImage}</th>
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
                <tr>
                  <td className="h-6 border-0 border-x-0 border-y-0 bg-transparent p-0" colSpan={6} aria-hidden="true" />
                </tr>
                {subfolderSpecs.length > 0 ? (
                  <tr>
                    <td
                      className="border-b border-border bg-[#151d2e] px-3 py-2.5 text-left text-sm font-semibold uppercase tracking-wide text-foreground"
                      colSpan={6}
                    >
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 font-semibold uppercase tracking-wide text-foreground shadow-none"
                        aria-expanded={subfoldersOpen}
                        onClick={toggleSubfolders}
                      >
                        {subfoldersOpen ? (
                          <ChevronDown size={16} aria-hidden="true" />
                        ) : (
                          <ChevronRight size={16} aria-hidden="true" />
                        )}
                        {UI_TEXT.folderAiSummarySubfolders}
                        {subfoldersOpen && subfoldersLoading ? (
                          <PendingSpinner className="h-3.5 w-3.5" />
                        ) : null}
                      </button>
                    </td>
                  </tr>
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
