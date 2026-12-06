import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { Loader, Pause, Play } from "lucide-react";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import { FolderSpeechMenuRow, SPEECH_MENU_LABEL } from "./FolderSpeechMenuRow";
import { POPOVER_MENU_ICON_SIZE, PopoverMenuLabel } from "./popover-menu";
import { FolderMenuBackButton, MenuCheckboxOption, MenuDrillRow, MenuRunRow } from "./sidebar-tree-folder-menu-pages";
import type { FaceDetectionRunScope } from "../lib/face-detection-run-scope";

type AiMenuJob = "semantic" | "faces" | "photos" | "path" | "speech";

const START_SEMANTIC_TITLE = "Start AI search indexing";
const START_FACE_TITLE = "Start face detection";
const START_PHOTO_TITLE = "Start Analysis and data extraction";
const START_PATH_TITLE = "Start path metadata (LLM)";
const CANCEL_PATH_TITLE = "Cancel path metadata extraction";

export interface SidebarAiAnalysisMenuProps {
  folderPath: string;
  onBackToRoot: () => void;
  onClose: () => void;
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
}

export function SidebarAiAnalysisMenu({
  folderPath,
  onBackToRoot,
  onClose,
  onAnalyzePhotos,
  onCancelAnalysis,
  onDetectFaces,
  onCancelFaceDetection,
  onIndexSemantic,
  onCancelSemanticIndex,
  onAnalyzeFolderPathMetadata,
  onCancelPathAnalysis,
}: SidebarAiAnalysisMenuProps): ReactElement {
  const aiStatus = useDesktopStore((state) => state.aiStatus);
  const faceStatus = useDesktopStore((state) => state.faceStatus);
  const semanticIndexStatus = useDesktopStore((state) => state.semanticIndexStatus);
  const pathAnalysisStatus = useDesktopStore((state) => state.pathAnalysisStatus);
  const pathExtractionUseLlm = useDesktopStore((state) => state.pathExtractionSettings.useLlm);
  const detectFacesInVideoFiles = useDesktopStore((state) => state.faceDetectionSettings.detectFacesInVideoFiles);

  const [job, setJob] = useState<AiMenuJob | null>(null);
  const [semanticIncludeSubfolders, setSemanticIncludeSubfolders] = useState(true);
  const [semanticOverrideExisting, setSemanticOverrideExisting] = useState(false);
  const [faceIncludeSubfolders, setFaceIncludeSubfolders] = useState(true);
  const [faceOverrideExisting, setFaceOverrideExisting] = useState(false);
  const [faceIncludeVideos, setFaceIncludeVideos] = useState(detectFacesInVideoFiles);
  const [photoIncludeSubfolders, setPhotoIncludeSubfolders] = useState(true);
  const [photoOverrideExisting, setPhotoOverrideExisting] = useState(false);
  const [pathIncludeSubfolders, setPathIncludeSubfolders] = useState(true);

  useEffect(() => {
    setFaceIncludeVideos(detectFacesInVideoFiles);
  }, [detectFacesInVideoFiles]);

  const showPathJob = Boolean(pathExtractionUseLlm && onAnalyzeFolderPathMetadata && onCancelPathAnalysis);
  const hasFolder = Boolean(folderPath);

  if (job === null) {
    return (
      <>
        <FolderMenuBackButton onBack={onBackToRoot} />
        <MenuDrillRow label={UI_TEXT.semanticIndexTitle} onOpen={() => setJob("semantic")} />
        <MenuDrillRow label={UI_TEXT.faceDetection} onOpen={() => setJob("faces")} />
        <MenuDrillRow label={UI_TEXT.photoAIAnalysis} onOpen={() => setJob("photos")} />
        {showPathJob ? <MenuDrillRow label={UI_TEXT.pathAnalysisMenuTitle} onOpen={() => setJob("path")} /> : null}
        <MenuDrillRow label={SPEECH_MENU_LABEL} onOpen={() => setJob("speech")} />
      </>
    );
  }

  const jobLabel =
    job === "semantic"
      ? UI_TEXT.semanticIndexTitle
      : job === "faces"
        ? UI_TEXT.faceDetection
        : job === "photos"
          ? UI_TEXT.photoAIAnalysis
          : job === "path"
            ? UI_TEXT.pathAnalysisMenuTitle
            : SPEECH_MENU_LABEL;

  return (
    <>
      <FolderMenuBackButton label={jobLabel} onBack={() => setJob(null)} />
      {job === "semantic" ? (
        <AiJobOptions
          running={semanticIndexStatus === "running"}
          startTitle={START_SEMANTIC_TITLE}
          cancelTitle={UI_TEXT.cancelSemanticIndex}
          disabled={!hasFolder}
          includeSubfolders={semanticIncludeSubfolders}
          onIncludeSubfoldersChange={setSemanticIncludeSubfolders}
          overrideExisting={semanticOverrideExisting}
          onOverrideExistingChange={setSemanticOverrideExisting}
          onRun={() => {
            if (semanticIndexStatus === "running") {
              onCancelSemanticIndex();
            } else {
              onIndexSemantic(folderPath, semanticIncludeSubfolders, semanticOverrideExisting);
            }
            onClose();
          }}
        />
      ) : null}
      {job === "faces" ? (
        <AiJobOptions
          running={faceStatus === "running"}
          startTitle={START_FACE_TITLE}
          cancelTitle={UI_TEXT.cancelFaceDetection}
          disabled={!hasFolder}
          includeSubfolders={faceIncludeSubfolders}
          onIncludeSubfoldersChange={setFaceIncludeSubfolders}
          overrideExisting={faceOverrideExisting}
          onOverrideExistingChange={setFaceOverrideExisting}
          onRun={() => {
            if (faceStatus === "running") {
              onCancelFaceDetection();
            } else {
              onDetectFaces(folderPath, faceIncludeSubfolders, faceOverrideExisting, {
                includeVideos: faceIncludeVideos,
              });
            }
            onClose();
          }}
        >
          <MenuCheckboxOption
            label={UI_TEXT.faceDetectionIncludeVideos}
            checked={faceIncludeVideos}
            disabled={faceStatus === "running"}
            onChange={setFaceIncludeVideos}
          />
        </AiJobOptions>
      ) : null}
      {job === "photos" ? (
        <AiJobOptions
          running={aiStatus === "running"}
          startTitle={START_PHOTO_TITLE}
          cancelTitle={UI_TEXT.cancelPhotoAnalysis}
          disabled={!hasFolder}
          includeSubfolders={photoIncludeSubfolders}
          onIncludeSubfoldersChange={setPhotoIncludeSubfolders}
          overrideExisting={photoOverrideExisting}
          onOverrideExistingChange={setPhotoOverrideExisting}
          onRun={() => {
            if (aiStatus === "running") {
              onCancelAnalysis();
            } else {
              onAnalyzePhotos(folderPath, photoIncludeSubfolders, photoOverrideExisting);
            }
            onClose();
          }}
        />
      ) : null}
      {job === "path" && onAnalyzeFolderPathMetadata && onCancelPathAnalysis ? (
        <AiJobOptions
          running={pathAnalysisStatus === "running"}
          startTitle={START_PATH_TITLE}
          cancelTitle={CANCEL_PATH_TITLE}
          disabled={!hasFolder}
          includeSubfolders={pathIncludeSubfolders}
          onIncludeSubfoldersChange={setPathIncludeSubfolders}
          onRun={() => {
            if (pathAnalysisStatus === "running") {
              onCancelPathAnalysis();
            } else {
              onAnalyzeFolderPathMetadata(folderPath, pathIncludeSubfolders);
            }
          }}
        />
      ) : null}
      {job === "speech" ? <FolderSpeechMenuRow targetFolderPath={folderPath} presentation="page" /> : null}
    </>
  );
}

function AiJobOptions({
  running,
  startTitle,
  cancelTitle,
  disabled,
  includeSubfolders,
  onIncludeSubfoldersChange,
  overrideExisting,
  onOverrideExistingChange,
  onRun,
  children,
}: {
  running: boolean;
  startTitle: string;
  cancelTitle: string;
  disabled: boolean;
  includeSubfolders: boolean;
  onIncludeSubfoldersChange: (includeSubfolders: boolean) => void;
  overrideExisting?: boolean;
  onOverrideExistingChange?: (overrideExisting: boolean) => void;
  onRun: () => void;
  children?: ReactNode;
}): ReactElement {
  const title = running ? cancelTitle : startTitle;
  return (
    <>
      <MenuRunRow
        label={running ? cancelTitle : UI_TEXT.folderMenuStart}
        title={title}
        disabled={disabled}
        onRun={onRun}
        icon={
          running ? (
            <>
              <Loader size={12} className="animate-spin" aria-hidden="true" />
              <Pause size={12} aria-hidden="true" />
            </>
          ) : (
            <Play size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />
          )
        }
      />
      <PopoverMenuLabel>{UI_TEXT.folderMenuSettings}</PopoverMenuLabel>
      <MenuCheckboxOption
        label="Include sub-folders"
        checked={includeSubfolders}
        disabled={running}
        onChange={onIncludeSubfoldersChange}
      />
      {children}
      {onOverrideExistingChange && overrideExisting !== undefined ? (
        <MenuCheckboxOption
          label="Override existing"
          checked={overrideExisting}
          disabled={running}
          onChange={onOverrideExistingChange}
        />
      ) : null}
    </>
  );
}
