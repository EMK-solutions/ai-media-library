import { useState, type CSSProperties, type ReactElement, type Ref } from "react";
import { UI_TEXT } from "../lib/ui-text";
import { PopoverMenu } from "./popover-menu";
import { SidebarAiAnalysisMenu } from "./SidebarAiAnalysisMenu";
import {
  DuplicateMenuPage,
  FolderMenuBackButton,
  FolderMenuRootPage,
  ScanMenuPage,
  type FolderMenuPage,
} from "./sidebar-tree-folder-menu-pages";
import type { FaceDetectionRunScope } from "../lib/face-detection-run-scope";

export interface SidebarTreeFolderMenuProps {
  menuRef: Ref<HTMLDivElement | null>;
  style: CSSProperties;
  folderPath: string;
  isLibraryRoot: boolean;
  isMetadataScanRunning: boolean;
  scanIncludeSubfolders: boolean;
  onScanIncludeSubfoldersChange: (includeSubfolders: boolean) => void;
  duplicateIncludeSubfolders: boolean;
  onDuplicateIncludeSubfoldersChange: (includeSubfolders: boolean) => void;
  onClose: () => void;
  onOpenFolderAiSummary: (folderPath: string) => void;
  onScanForFileChanges: (folderPath: string, recursive: boolean) => void;
  onCancelMetadataScan: () => void;
  onRemoveLibrary: (rootPath: string) => void;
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
  onAnalyzeFolderPathMetadata?: (folderPath: string, recursive: boolean) => void;
  onCancelPathAnalysis?: () => void;
  onCheckDuplicateFiles?: (folderPath: string, recursive: boolean) => void;
}

export function SidebarTreeFolderMenu({
  menuRef,
  style,
  folderPath,
  isLibraryRoot,
  isMetadataScanRunning,
  scanIncludeSubfolders,
  onScanIncludeSubfoldersChange,
  duplicateIncludeSubfolders,
  onDuplicateIncludeSubfoldersChange,
  onClose,
  onOpenFolderAiSummary,
  onScanForFileChanges,
  onCancelMetadataScan,
  onRemoveLibrary,
  onAnalyzePhotos,
  onCancelAnalysis,
  onDetectFaces,
  onCancelFaceDetection,
  onIndexSemantic,
  onCancelSemanticIndex,
  onAnalyzeFolderPathMetadata,
  onCancelPathAnalysis,
  onCheckDuplicateFiles,
}: SidebarTreeFolderMenuProps): ReactElement {
  const [page, setPage] = useState<FolderMenuPage>("root");

  return (
    <PopoverMenu
      menuRef={menuRef}
      label="Folder menu"
      // 16px is the distance to both window edges that the tree keeps.
      className="z-[1000] max-h-[calc(100vh-16px)] min-w-[260px] overflow-y-auto"
      style={style}
      sidebarTreeMenu
    >
      {page === "root" ? (
        <FolderMenuRootPage
          isLibraryRoot={isLibraryRoot}
          showDuplicates={Boolean(onCheckDuplicateFiles)}
          onOpenDashboard={() => {
            onOpenFolderAiSummary(folderPath);
            onClose();
          }}
          onOpenPage={setPage}
          onRemove={() => {
            onRemoveLibrary(folderPath);
            onClose();
          }}
        />
      ) : page === "ai" ? (
        <SidebarAiAnalysisMenu
          folderPath={folderPath}
          onBackToRoot={() => setPage("root")}
          onClose={onClose}
          onAnalyzePhotos={onAnalyzePhotos}
          onCancelAnalysis={onCancelAnalysis}
          onDetectFaces={onDetectFaces}
          onCancelFaceDetection={onCancelFaceDetection}
          onIndexSemantic={onIndexSemantic}
          onCancelSemanticIndex={onCancelSemanticIndex}
          onAnalyzeFolderPathMetadata={onAnalyzeFolderPathMetadata}
          onCancelPathAnalysis={onCancelPathAnalysis}
        />
      ) : (
        <>
          <FolderMenuBackButton
            label={page === "scan" ? UI_TEXT.folderMenuScan : UI_TEXT.folderMenuDuplicates}
            onBack={() => setPage("root")}
          />
          {page === "scan" ? (
            <ScanMenuPage
              folderPath={folderPath}
              isMetadataScanRunning={isMetadataScanRunning}
              includeSubfolders={scanIncludeSubfolders}
              onIncludeSubfoldersChange={onScanIncludeSubfoldersChange}
              onStart={() => {
                onScanForFileChanges(folderPath, scanIncludeSubfolders);
                onClose();
              }}
              onCancel={onCancelMetadataScan}
            />
          ) : null}
          {page === "duplicates" && onCheckDuplicateFiles ? (
            <DuplicateMenuPage
              folderPath={folderPath}
              includeSubfolders={duplicateIncludeSubfolders}
              onIncludeSubfoldersChange={onDuplicateIncludeSubfoldersChange}
              onRun={() => {
                onCheckDuplicateFiles(folderPath, duplicateIncludeSubfolders);
                onClose();
              }}
            />
          ) : null}
        </>
      )}
    </PopoverMenu>
  );
}
