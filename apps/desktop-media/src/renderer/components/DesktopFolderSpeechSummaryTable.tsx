import { useEffect, useState, type ReactElement } from "react";
import type {
  FolderAiPipelineCounts,
  FolderAiPipelineKind,
  FolderSpeechSummaryStreamRowSpec,
} from "../../shared/ipc";
import { FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS, FOLDER_SPEECH_SUMMARY_SUBFOLDER_ROW_PREFIX } from "../../shared/ipc";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";
import { UI_TEXT } from "../lib/ui-text";
import { SpeechSummaryRow } from "./desktop-folder-speech-summary-table-row";
import {
  SummarySubfoldersBand,
  SummaryTableMessages,
  summaryTableHeadClass,
  summaryTableNumberHeadClass,
} from "./folder-ai-summary/SummaryTableParts";
import { dataTableClass, dataTableFrameClass } from "./ui/data-table";

export interface DesktopFolderSpeechSummaryTableProps {
  rootFolderPath: string;
  rowSpecs: FolderSpeechSummaryStreamRowSpec[];
  speechByRowId: Record<string, FolderAiPipelineCounts>;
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

export function DesktopFolderSpeechSummaryTable({
  rootFolderPath,
  rowSpecs,
  speechByRowId,
  allDone,
  streamError,
  onOpenFolderSummary,
  onOpenFailedList,
  onRunPipeline,
  actionPendingPipeline,
  subfoldersLoading = false,
  onRequestSubfolders,
}: DesktopFolderSpeechSummaryTableProps): ReactElement {
  const [subfoldersOpen, setSubfoldersOpen] = useState(false);
  useEffect(() => {
    setSubfoldersOpen(false);
  }, [rootFolderPath]);
  const singleFolderLayout =
    rowSpecs.length === 1 && rowSpecs[0]?.rowId === FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.singleFolder;
  const treeLayout = !singleFolderLayout && rowSpecs.length > 0;
  const subfolderSpecs = rowSpecs.filter((spec) => spec.rowId.startsWith(FOLDER_SPEECH_SUMMARY_SUBFOLDER_ROW_PREFIX));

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
        computingText={rowSpecs.length > 0 && !allDone ? UI_TEXT.folderSpeechTableComputing : null}
      />

      <div className={dataTableFrameClass}>
        <table className={dataTableClass}>
          <thead>
            <tr>
              <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryColumnFolder}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderSpeechTableColumnVideos}</th>
              <th className={summaryTableHeadClass}>{UI_TEXT.folderAiSummaryTabSpeechToText}</th>
              <th className={summaryTableHeadClass}>{UI_TEXT.folderSpeechTableColumnSearchIndex}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderSpeechTableColumnTranscribed}</th>
              <th className={summaryTableNumberHeadClass}>{UI_TEXT.folderSpeechTableColumnLanguages}</th>
            </tr>
          </thead>
          <tbody>
            {singleFolderLayout && rowSpecs[0] ? (
              <SpeechSummaryRow
                rootFolderPath={rootFolderPath}
                spec={rowSpecs[0]}
                speech={speechByRowId[rowSpecs[0].rowId]}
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
                  .filter((spec) => spec.rowId === FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.selectedRecursive)
                  .map((spec) => (
                    <SpeechSummaryRow
                      key={spec.rowId}
                      rootFolderPath={rootFolderPath}
                      spec={spec}
                      speech={speechByRowId[spec.rowId]}
                      highlighted
                      onOpenFolderSummary={onOpenFolderSummary}
                      onOpenFailedList={onOpenFailedList}
                      onRunPipeline={onRunPipeline}
                      actionPendingPipeline={actionPendingPipeline}
                    />
                  ))}
                {rowSpecs
                  .filter((spec) => spec.rowId === FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.selectedDirect)
                  .map((spec) => (
                    <SpeechSummaryRow
                      key={spec.rowId}
                      rootFolderPath={rootFolderPath}
                      spec={spec}
                      speech={speechByRowId[spec.rowId]}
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
                      <SpeechSummaryRow
                        key={spec.rowId}
                        rootFolderPath={rootFolderPath}
                        spec={spec}
                        speech={speechByRowId[spec.rowId]}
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
