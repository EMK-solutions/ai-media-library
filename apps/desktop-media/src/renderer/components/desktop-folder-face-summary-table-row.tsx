import type { ReactElement } from "react";
import type {
  FolderAiCoverageReport,
  FolderAiPipelineKind,
  FolderFaceSummary,
  FolderFaceSummaryStreamRowSpec,
} from "../../shared/ipc";
import {
  FOLDER_FACE_SUMMARY_STREAM_ROW_IDS,
  FOLDER_FACE_SUMMARY_SUBFOLDER_ROW_PREFIX,
} from "../../shared/ipc";
import { hideImageFaceDetailColumns, resolveFaceKinds } from "../lib/face-kind-coverage";
import { folderDisplayNameFromPath } from "../lib/folder-ai-summary-formatters";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";
import { UI_TEXT } from "../lib/ui-text";
import {
  CellSpinner,
  FacesTaggedBody,
  PeoplePerImageBody,
  SuggestedMatchesBody,
  TableCellEmDash,
} from "./desktop-folder-face-summary-table-cells";
import { FaceDetectionStatusStack, FaceMediaCountStack } from "./folder-ai-summary/FaceDetectionStatusStack";
import { SummaryFolderName, summaryTableCellClass } from "./folder-ai-summary/SummaryTableParts";
import { dataTableRowClass } from "./ui/data-table";

function rowFolderLabel(spec: FolderFaceSummaryStreamRowSpec, rootFolderPath: string): string {
  if (spec.rowId === FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedRecursive) {
    return UI_TEXT.folderAiSummaryThisFolder;
  }
  if (spec.rowId === FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedDirect) {
    return UI_TEXT.folderAiSummaryThisFolderDirectOnly;
  }
  if (spec.rowId === FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.singleFolder) {
    return folderDisplayNameFromPath(rootFolderPath);
  }
  return spec.name;
}

interface FaceSummaryRowProps {
  rootFolderPath: string;
  spec: FolderFaceSummaryStreamRowSpec;
  summary: FolderFaceSummary | undefined;
  coverage: FolderAiCoverageReport | undefined;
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

export function FaceSummaryRow({
  rootFolderPath,
  spec,
  summary,
  coverage,
  highlighted = false,
  noBottomBorder = false,
  onOpenFolderSummary,
  onOpenFailedList,
  onRunPipeline,
  actionPendingPipeline,
}: FaceSummaryRowProps): ReactElement {
  const detailsReady = summary !== undefined && coverage !== undefined;
  const imagePipeline = coverage ? resolveFaceKinds(coverage).images : undefined;
  const zeroImages = detailsReady && (imagePipeline?.totalImages ?? 0) === 0;
  const zeroFaces = summary !== undefined && detailsReady && !zeroImages && summary.detectedFaces === 0;
  /** Image detection has not produced a success yet — hide face-detail columns (not dashes). */
  const hideFaceDetailColumns =
    detailsReady && imagePipeline !== undefined && hideImageFaceDetailColumns(imagePipeline);
  const folderLabel = rowFolderLabel(spec, rootFolderPath);
  const subfolderPath = spec.rowId.startsWith(FOLDER_FACE_SUMMARY_SUBFOLDER_ROW_PREFIX)
    ? spec.folderPath
    : undefined;
  const showPipelineActions = spec.rowId === FOLDER_FACE_SUMMARY_STREAM_ROW_IDS.selectedDirect;

  const failedHandler =
    coverage && onOpenFailedList
      ? (): void => onOpenFailedList(coverage.folderPath, "face", coverage.recursive, folderLabel)
      : undefined;

  const cellClass = summaryTableCellClass({ last: noBottomBorder });
  const numberCellClass = summaryTableCellClass({ last: noBottomBorder, number: true });

  return (
    <tr className={dataTableRowClass({ selected: highlighted })}>
      <td className={summaryTableCellClass({ last: noBottomBorder, folder: true })}>
        <SummaryFolderName label={folderLabel} folderPath={subfolderPath} onOpen={onOpenFolderSummary} />
      </td>
      <td className={numberCellClass}>
        {coverage === undefined ? (
          <CellSpinner />
        ) : (
          <FaceMediaCountStack coverage={coverage} videoFileCount={coverage.speech?.totalImages ?? 0} />
        )}
      </td>
      <td className={cellClass}>
        {coverage === undefined ? (
          <CellSpinner />
        ) : (
          <FaceDetectionStatusStack
            coverage={coverage}
            videoFileCount={coverage.speech?.totalImages ?? 0}
            showRunAction={showPipelineActions}
            onRunPipeline={onRunPipeline}
            actionPending={actionPendingPipeline === "face"}
            onOpenFailedList={failedHandler}
          />
        )}
      </td>
      <td className={numberCellClass}>
        {summary === undefined || coverage === undefined ? (
          <CellSpinner />
        ) : zeroImages ? (
          <TableCellEmDash />
        ) : hideFaceDetailColumns ? null : (
          <FacesTaggedBody summary={summary} showTaggedSubline={summary.detectedFaces > 0} />
        )}
      </td>
      <td className={numberCellClass}>
        {summary === undefined || coverage === undefined ? (
          <CellSpinner />
        ) : zeroImages ? (
          <TableCellEmDash />
        ) : hideFaceDetailColumns ? null : zeroFaces ? (
          <TableCellEmDash />
        ) : (
          <SuggestedMatchesBody summary={summary} />
        )}
      </td>
      <td className={cellClass}>
        {summary === undefined || coverage === undefined ? (
          <CellSpinner />
        ) : zeroImages ? (
          <TableCellEmDash />
        ) : hideFaceDetailColumns ? null : zeroFaces ? (
          <TableCellEmDash />
        ) : (
          <PeoplePerImageBody summary={summary} />
        )}
      </td>
    </tr>
  );
}
