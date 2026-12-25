import type { SubfolderDetailTab, SummaryTab } from "../types/folder-ai-summary-types";
import { UI_TEXT } from "./ui-text";

export const SUMMARY_TABS: ReadonlyArray<{ id: SummaryTab; label: string }> = [
  { id: "summary", label: UI_TEXT.folderAiSummaryTabSummary },
  { id: "ai", label: UI_TEXT.folderAiSummaryTabAiPipelines },
  { id: "face", label: UI_TEXT.folderAiSummaryTabFaceDetection },
  { id: "speech", label: UI_TEXT.folderAiSummaryTabSpeechToText },
  { id: "geo", label: UI_TEXT.folderAiSummaryTabGeoLocation },
];

export const SUBFOLDER_DETAIL_TABS: ReadonlyArray<{ id: SubfolderDetailTab; label: string }> = [
  { id: "pipelines", label: UI_TEXT.folderAiSummarySubfoldersNestedTabAiPipelines },
  { id: "quick", label: UI_TEXT.folderAiSummarySubfoldersNestedTabQuickScan },
];
