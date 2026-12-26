import type { ReactElement } from "react";
import { Plus } from "lucide-react";
import { SidebarTree } from "./SidebarTree";
import { buttonClass } from "./ui/button-class";
import type { DesktopPipelineHandlers } from "../hooks/use-desktop-pipeline-handlers";
import { UI_TEXT } from "../lib/ui-text";
import type { DesktopStoreState } from "../stores/desktop-store";

interface DesktopFoldersSidebarPanelProps {
  libraryRoots: DesktopStoreState["libraryRoots"];
  selectedFolder: DesktopStoreState["selectedFolder"];
  expandedFolders: DesktopStoreState["expandedFolders"];
  childrenByPath: DesktopStoreState["childrenByPath"];
  folderAnalysisByPath: DesktopStoreState["folderAnalysisByPath"];
  folderStatusProgressByPath: DesktopStoreState["folderStatusProgressByPath"];
  pipeline: DesktopPipelineHandlers;
  handleAddLibrary: () => Promise<void>;
  handleToggleExpand: (folderPath: string) => Promise<void>;
  handleSelectFolder: (folderPath: string) => Promise<void>;
  handleRemoveLibrary: (rootPath: string) => void;
  handleOpenFolderAiSummary: (folderPath: string) => void;
  handleCheckDuplicateFiles?: (folderPath: string, recursive: boolean) => void;
}

export function DesktopFoldersSidebarPanel({
  libraryRoots,
  selectedFolder,
  expandedFolders,
  childrenByPath,
  folderAnalysisByPath,
  folderStatusProgressByPath,
  pipeline,
  handleAddLibrary,
  handleToggleExpand,
  handleSelectFolder,
  handleRemoveLibrary,
  handleOpenFolderAiSummary,
  handleCheckDuplicateFiles,
}: DesktopFoldersSidebarPanelProps): ReactElement {
  return (
    <div className="space-y-2">
      <SidebarTree
        roots={libraryRoots}
        selectedFolder={selectedFolder}
        expanded={expandedFolders}
        childrenByPath={childrenByPath}
        folderAnalysisByPath={folderAnalysisByPath}
        folderStatusProgressByPath={folderStatusProgressByPath}
        collapsed={false}
        onToggleExpand={handleToggleExpand}
        onSelectFolder={handleSelectFolder}
        onRemoveLibrary={handleRemoveLibrary}
        onScanForFileChanges={(folderPath, recursive) =>
          void pipeline.handleScanForFileChanges(folderPath, recursive)
        }
        onCancelMetadataScan={() => void pipeline.handleCancelMetadataScan()}
        onAnalyzePhotos={(folderPath, recursive, overrideExisting) =>
          void pipeline.handleAnalyzePhotos(folderPath, recursive, overrideExisting)
        }
        onCancelAnalysis={() => void pipeline.handleCancelAnalysis()}
        onDetectFaces={(folderPath, recursive, overrideExisting, scope) =>
          void pipeline.handleDetectFaces(folderPath, recursive, overrideExisting, scope)
        }
        onCancelFaceDetection={() => void pipeline.handleCancelFaceDetection()}
        onIndexSemantic={(folderPath, recursive, overrideExisting) =>
          void pipeline.handleIndexSemantic(folderPath, recursive, overrideExisting)
        }
        onCancelSemanticIndex={() => void pipeline.handleCancelSemanticIndex()}
        onOpenFolderAiSummary={handleOpenFolderAiSummary}
        onAnalyzeFolderPathMetadata={(folderPath, recursive) =>
          void pipeline.handleAnalyzeFolderPathMetadata(folderPath, recursive)
        }
        onCancelPathAnalysis={() => void pipeline.handleCancelPathAnalysis()}
        onCheckDuplicateFiles={
          handleCheckDuplicateFiles
            ? (folderPath, recursive) => {
                handleCheckDuplicateFiles(folderPath, recursive);
              }
            : undefined
        }
      />
      {libraryRoots.length === 0 ? (
        <button
          type="button"
          onClick={() => void handleAddLibrary()}
          className={buttonClass({ variant: "secondary", className: "w-full justify-start" })}
        >
          <Plus size={16} aria-hidden="true" />
          {UI_TEXT.addLibrary}
        </button>
      ) : null}
    </div>
  );
}
