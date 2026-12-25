import type { ReactElement } from "react";
import type { FolderAiPipelineCounts, FolderAiPipelineKind, FolderSpeechSummaryStreamRowSpec } from "../../shared/ipc";
import {
  FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS,
  FOLDER_SPEECH_SUMMARY_SUBFOLDER_ROW_PREFIX,
} from "../../shared/ipc";
import { folderDisplayNameFromPath, formatGroupedInt } from "../lib/folder-ai-summary-formatters";
import { formatTopSpeechLanguages } from "../lib/speech-language-label";
import { speechSearchIndexPipeline } from "./folder-ai-summary/speech-coverage-items";
import { UI_TEXT } from "../lib/ui-text";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";
import { CellSpinner, TableCellEmDash } from "./desktop-folder-face-summary-table-cells";
import { PipelineStatusCell } from "./DesktopFolderAiPipelineStatusCell";
import { SummaryFolderName, summaryTableCellClass } from "./folder-ai-summary/SummaryTableParts";
import { dataTableRowClass } from "./ui/data-table";

function rowFolderLabel(spec: FolderSpeechSummaryStreamRowSpec, rootFolderPath: string): string {
  if (spec.rowId === FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.selectedRecursive) {
    return UI_TEXT.folderAiSummaryThisFolder;
  }
  if (spec.rowId === FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.selectedDirect) {
    return UI_TEXT.folderAiSummaryThisFolderDirectOnly;
  }
  if (spec.rowId === FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.singleFolder) {
    return folderDisplayNameFromPath(rootFolderPath);
  }
  return spec.name;
}

function TranscribedBody({ speech }: { speech: FolderAiPipelineCounts }): ReactElement {
  if (speech.totalImages <= 0) return <TableCellEmDash />;
  return (
    <div className="flex flex-col gap-0.5">
      <span>{formatGroupedInt(speech.doneCount)}</span>
      {(speech.videosWithoutVoiceCount ?? 0) > 0 ? (
        <span className="text-xs text-muted-foreground">
          {UI_TEXT.folderAiSummarySpeechWithoutVoice}: {formatGroupedInt(speech.videosWithoutVoiceCount ?? 0)}
        </span>
      ) : null}
    </div>
  );
}

function LanguagesBody({ speech }: { speech: FolderAiPipelineCounts }): ReactElement {
  if ((speech.languageCount ?? 0) <= 0) return <TableCellEmDash />;
  const top = formatTopSpeechLanguages(speech.topLanguages ?? []);
  return (
    <div className="flex flex-col gap-0.5">
      <span>{formatGroupedInt(speech.languageCount ?? 0)}</span>
      {top ? <span className="whitespace-normal text-xs text-muted-foreground">{top}</span> : null}
    </div>
  );
}

interface SpeechSummaryRowProps {
  rootFolderPath: string;
  spec: FolderSpeechSummaryStreamRowSpec;
  speech: FolderAiPipelineCounts | undefined;
  highlighted?: boolean;
  noBottomBorder?: boolean;
  onOpenFolderSummary?: (folderPath: string) => void;
  onOpenFailedList?: (
    folderPath: string,
    pipeline: FolderAiPipelineKind,
    recursive: boolean,
    folderLabel: string,
  ) => void;
  onRunPipeline?: (pipeline: SummaryPipelineKind) => void;
  actionPendingPipeline?: SummaryPipelineKind | null;
}

export function SpeechSummaryRow({
  rootFolderPath,
  spec,
  speech,
  highlighted = false,
  noBottomBorder = false,
  onOpenFolderSummary,
  onOpenFailedList,
  onRunPipeline,
  actionPendingPipeline,
}: SpeechSummaryRowProps): ReactElement {
  const loading = speech === undefined;
  const folderLabel = rowFolderLabel(spec, rootFolderPath);
  const subfolderPath = spec.rowId.startsWith(FOLDER_SPEECH_SUMMARY_SUBFOLDER_ROW_PREFIX)
    ? spec.folderPath
    : undefined;
  const showPipelineActions = spec.rowId === FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS.selectedDirect;
  const cellClass = summaryTableCellClass({ last: noBottomBorder });
  const numberCellClass = summaryTableCellClass({ last: noBottomBorder, number: true });

  const failedHandler =
    speech && onOpenFailedList
      ? (): void => onOpenFailedList(spec.folderPath, "speech", spec.recursive, folderLabel)
      : undefined;

  return (
    <tr className={dataTableRowClass({ selected: highlighted })}>
      <td className={summaryTableCellClass({ last: noBottomBorder, folder: true })}>
        <SummaryFolderName label={folderLabel} folderPath={subfolderPath} onOpen={onOpenFolderSummary} />
      </td>
      <td className={numberCellClass}>{loading ? <CellSpinner /> : formatGroupedInt(speech.totalImages)}</td>
      <td className={cellClass}>
        {loading ? (
          <CellSpinner />
        ) : (
          <PipelineStatusCell
            pipeline={speech}
            actionPipeline={showPipelineActions ? "speech" : undefined}
            onRunPipeline={showPipelineActions ? onRunPipeline : undefined}
            actionPending={actionPendingPipeline === "speech"}
            onOpenFailedList={failedHandler}
            hideProcessedCount
          />
        )}
      </td>
      <td className={cellClass}>
        {loading ? <CellSpinner /> : <PipelineStatusCell pipeline={speechSearchIndexPipeline(speech)} hideProcessedCount />}
      </td>
      <td className={numberCellClass}>{loading ? <CellSpinner /> : <TranscribedBody speech={speech} />}</td>
      <td className={numberCellClass}>{loading ? <CellSpinner /> : <LanguagesBody speech={speech} />}</td>
    </tr>
  );
}
