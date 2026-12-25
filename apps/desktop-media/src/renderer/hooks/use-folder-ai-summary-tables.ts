import type { ComponentProps } from "react";
import type { DesktopFolderAiSummaryTable } from "../components/DesktopFolderAiSummaryTable";
import type { DesktopFolderFaceSummaryTable } from "../components/DesktopFolderFaceSummaryTable";
import type { DesktopFolderGeoSummaryTable } from "../components/DesktopFolderGeoSummaryTable";
import type { DesktopFolderSpeechSummaryTable } from "../components/DesktopFolderSpeechSummaryTable";
import type { FolderAiPipelineKind } from "../../shared/ipc";
import type { SummaryPipelineKind, SummaryTab } from "../types/folder-ai-summary-types";
import { useFolderAiSummaryTableStream } from "./use-folder-ai-summary-table-stream";
import { useFolderFaceSummaryStream } from "./use-folder-face-summary-stream";
import { useFolderSpeechSummaryStream } from "./use-folder-speech-summary-stream";

/** A table shows only when `status` is `ready`. An error with rows on screen belongs to the table. */
export interface FolderAiSummaryTableModel<Props> {
  status: "loading" | "failed" | "ready";
  error: string | null;
  props: Props;
}

export interface FolderAiSummaryTables {
  face: FolderAiSummaryTableModel<ComponentProps<typeof DesktopFolderFaceSummaryTable>>;
  speech: FolderAiSummaryTableModel<ComponentProps<typeof DesktopFolderSpeechSummaryTable>>;
  ai: FolderAiSummaryTableModel<ComponentProps<typeof DesktopFolderAiSummaryTable>>;
  geo: FolderAiSummaryTableModel<ComponentProps<typeof DesktopFolderGeoSummaryTable>>;
  /** Loads the rows of the open tab again. */
  refresh: () => void;
}

interface FolderAiSummaryTablesOptions {
  folderPath: string;
  activeTab: SummaryTab;
  /** False while the summary loads, failed, or the failed list is open. */
  enabled: boolean;
  actionPendingPipeline: SummaryPipelineKind | null;
  onRunPipeline: (pipeline: SummaryPipelineKind) => void;
  onOpenFolderSummary?: (folderPath: string) => void;
  onOpenFailedList: (
    folderPath: string,
    pipeline: FolderAiPipelineKind,
    recursive: boolean,
    folderLabel: string,
  ) => void;
  onOpenRotationReview?: (folderPath: string, includeSubfolders: boolean) => void;
}

function tableModel<Props>(
  stream: { rowSpecs: readonly unknown[]; streamError: string | null },
  props: Props,
): FolderAiSummaryTableModel<Props> {
  const status = stream.rowSpecs.length > 0 ? "ready" : stream.streamError ? "failed" : "loading";
  return { status, error: stream.streamError, props };
}

/** Rows of the four streamed tables. Only the table of the open tab loads. */
export function useFolderAiSummaryTables({
  folderPath,
  activeTab,
  enabled,
  actionPendingPipeline,
  onRunPipeline,
  onOpenFolderSummary,
  onOpenFailedList,
  onOpenRotationReview,
}: FolderAiSummaryTablesOptions): FolderAiSummaryTables {
  const isAiOrGeoTab = activeTab === "ai" || activeTab === "geo";
  const face = useFolderFaceSummaryStream(folderPath, enabled && activeTab === "face");
  const speech = useFolderSpeechSummaryStream(folderPath, enabled && activeTab === "speech");
  const aiGeo = useFolderAiSummaryTableStream(folderPath, enabled && isAiOrGeoTab);

  const actions = { onOpenFolderSummary, onOpenFailedList, onRunPipeline, actionPendingPipeline };
  const aiGeoRows = {
    folderPath,
    selectedWithSubfolders: aiGeo.selectedWithSubfolders,
    selectedDirectOnly: aiGeo.selectedDirectOnly,
    subfolders: aiGeo.subfolders,
    streamRowsIncomplete: !aiGeo.allDone,
    streamError: aiGeo.streamError,
  };

  return {
    face: tableModel(face, {
      rootFolderPath: folderPath,
      rowSpecs: face.rowSpecs,
      summariesByRowId: face.summariesByRowId,
      coverageByRowId: face.coverageByRowId,
      allDone: face.allDone,
      streamError: face.streamError,
      subfoldersLoading: face.subfoldersLoading,
      onRequestSubfolders: face.requestSubfolders,
      ...actions,
    }),
    speech: tableModel(speech, {
      rootFolderPath: folderPath,
      rowSpecs: speech.rowSpecs,
      speechByRowId: speech.speechByRowId,
      allDone: speech.allDone,
      streamError: speech.streamError,
      subfoldersLoading: speech.subfoldersLoading,
      onRequestSubfolders: speech.requestSubfolders,
      ...actions,
    }),
    ai: tableModel(aiGeo, {
      ...aiGeoRows,
      ...actions,
      onOpenWronglyRotatedImages: onOpenRotationReview
        ? (reviewFolderPath: string) => onOpenRotationReview(reviewFolderPath, true)
        : undefined,
    }),
    geo: tableModel(aiGeo, { ...aiGeoRows, onOpenFolderSummary }),
    refresh: () => {
      if (activeTab === "face") face.refresh();
      if (activeTab === "speech") speech.refresh();
      if (isAiOrGeoTab) aiGeo.refresh();
    },
  };
}
