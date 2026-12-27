import type { ReactElement } from "react";
import { cn } from "../lib/cn";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import { FolderAnalysisMenuSection } from "./FolderAnalysisMenuSection";
import { analysisMenuRowLabelClass } from "./folder-analysis-menu-classes";
import type { FaceDetectionRunScope } from "../lib/face-detection-run-scope";
import type { MainPaneViewMode } from "../types/app-types";

interface DesktopActionsMenuProps {
  onSetMainPaneViewMode: (mode: MainPaneViewMode) => void;
  onOpenImageEditSuggestions?: () => void;
  onAnalyzePhotos: (folderPath: string, recursive: boolean, overrideExisting: boolean) => void;
  onCancelAnalysis: () => void;
  onDetectFaces: (
    folderPath: string,
    recursive: boolean,
    overrideExisting: boolean,
    scope?: FaceDetectionRunScope,
  ) => void;
  onCancelFaceDetection: () => void;
  onIndexSemantic: (folderPath: string, recursive: boolean, overrideExisting: boolean) => void;
  onCancelSemanticIndex: () => void;
  onCloseMenu: () => void;
  onAnalyzeFolderPathMetadata?: (folderPath: string, recursive: boolean) => void;
  onCancelPathAnalysis?: () => void;
}

export function DesktopActionsMenu({
  onSetMainPaneViewMode,
  onOpenImageEditSuggestions,
  onAnalyzePhotos,
  onCancelAnalysis,
  onDetectFaces,
  onCancelFaceDetection,
  onIndexSemantic,
  onCancelSemanticIndex,
  onCloseMenu,
  onAnalyzeFolderPathMetadata,
  onCancelPathAnalysis,
}: DesktopActionsMenuProps): ReactElement {
  const selectedFolder = useDesktopStore((s) => s.selectedFolder);

  return (
    <div
      className="desktop-actions-menu absolute right-0 top-9 z-40 grid max-h-[calc(100svh-4rem)] min-w-[280px] overflow-y-auto rounded-lg border border-border bg-popover py-1 shadow-md"
    >
      <button
        type="button"
        className={cn(analysisMenuRowLabelClass, "w-full pl-[30px] hover:bg-accent")}
        disabled={!selectedFolder}
        onClick={() => {
          if (onOpenImageEditSuggestions) {
            onOpenImageEditSuggestions();
          } else {
            onSetMainPaneViewMode("imageEditSuggestions");
          }
          onCloseMenu();
        }}
      >
        {UI_TEXT.imageEditSuggestions}
      </button>
      <FolderAnalysisMenuSection
        targetFolderPath={selectedFolder}
        onAnalyzePhotos={onAnalyzePhotos}
        onCancelAnalysis={onCancelAnalysis}
        onDetectFaces={onDetectFaces}
        onCancelFaceDetection={onCancelFaceDetection}
        onIndexSemantic={onIndexSemantic}
        onCancelSemanticIndex={onCancelSemanticIndex}
        onAnalyzeFolderPathMetadata={onAnalyzeFolderPathMetadata}
        onCancelPathAnalysis={onCancelPathAnalysis}
        onDismiss={onCloseMenu}
      />
    </div>
  );
}
