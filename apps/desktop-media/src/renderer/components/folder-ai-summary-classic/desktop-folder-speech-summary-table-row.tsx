import type { ReactElement } from "react";
import type { FolderAiPipelineCounts, FolderAiPipelineKind, FolderSpeechSummaryStreamRowSpec } from "../../../shared/ipc";
import {
  FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS,
  FOLDER_SPEECH_SUMMARY_SUBFOLDER_ROW_PREFIX,
} from "../../../shared/ipc";
import { cn } from "../../lib/cn";
import { folderDisplayNameFromPath, formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { formatTopSpeechLanguages } from "../../lib/speech-language-label";
import { speechSearchIndexPipeline } from "../folder-ai-summary/speech-coverage-items";
import { UI_TEXT } from "../../lib/ui-text";
import type { SummaryPipelineKind } from "../../types/folder-ai-summary-types";
import { CellSpinner, TableCellEmDash } from "./desktop-folder-face-summary-table-cells";
import { PipelineStatusCell } from "./DesktopFolderAiPipelineStatusCell";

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

function FolderCell({
  label,
  subfolderPath,
  onOpenFolderSummary,
}: {
  label: string;
  subfolderPath?: string;
  onOpenFolderSummary?: (folderPath: string) => void;
}): ReactElement {
  if (subfolderPath && onOpenFolderSummary) {
    return (
      <button
        type="button"
        className="m-0 cursor-pointer border-0 bg-transparent p-0 text-left font-inherit font-medium text-primary underline decoration-primary/45 underline-offset-2 shadow-none hover:decoration-primary focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--ring))]"
        onClick={() => onOpenFolderSummary(subfolderPath)}
        title={UI_TEXT.folderAiAnalysisSummary}
        aria-label={`${UI_TEXT.folderAiAnalysisSummary}: ${label}`}
      >
        {label}
      </button>
    );
  }
  return <>{label}</>;
}

function TranscribedBody({ speech }: { speech: FolderAiPipelineCounts }): ReactElement {
  if (speech.totalImages <= 0) return <TableCellEmDash />;
  return (
    <div className="flex flex-col gap-0.5">
      <span>{formatGroupedInt(speech.doneCount)}</span>
      {(speech.videosWithoutVoiceCount ?? 0) > 0 ? (
        <span className="text-[11px] leading-snug text-muted-foreground">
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
      {top ? <span className="text-[11px] leading-snug text-muted-foreground">{top}</span> : null}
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
  const cellClass = cn("border-b border-border px-3 py-2.5 text-left align-top", noBottomBorder && "border-b-0");

  const failedHandler =
    speech && onOpenFailedList
      ? (): void => onOpenFailedList(spec.folderPath, "speech", spec.recursive, folderLabel)
      : undefined;

  return (
    <tr className={highlighted ? "bg-primary/12" : undefined}>
      <td className={cn(cellClass, "font-medium", highlighted && "text-sm font-semibold")}>
        <FolderCell label={folderLabel} subfolderPath={subfolderPath} onOpenFolderSummary={onOpenFolderSummary} />
      </td>
      <td className={cellClass}>{loading ? <CellSpinner /> : formatGroupedInt(speech.totalImages)}</td>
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
      <td className={cellClass}>{loading ? <CellSpinner /> : <TranscribedBody speech={speech} />}</td>
      <td className={cellClass}>{loading ? <CellSpinner /> : <LanguagesBody speech={speech} />}</td>
    </tr>
  );
}
