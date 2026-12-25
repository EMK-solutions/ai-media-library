import { useEffect, useState, type ReactElement } from "react";
import { ChevronRight, Loader, Pause, Play } from "lucide-react";
import { cn } from "../lib/cn";
import { UI_TEXT } from "../lib/ui-text";
import { useDesktopStore } from "../stores/desktop-store";
import { FolderSpeechMenuRow } from "./FolderSpeechMenuRow";
import {
  analysisMenuCheckboxClass,
  analysisMenuOptionClass,
  analysisMenuOptionsClass,
  analysisMenuRowClass,
  analysisMenuRowLabelClass,
  analysisMenuRunButtonClass,
} from "./folder-analysis-menu-classes";
import type { FaceDetectionRunScope } from "../lib/face-detection-run-scope";

interface FolderAnalysisMenuSectionProps {
  targetFolderPath: string | null;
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
  /** Toolbar menus pass this so start/cancel actions hide the dropdown (sidebar menus omit). */
  onDismiss?: () => void;
}

export function FolderAnalysisMenuSection({
  targetFolderPath,
  onAnalyzePhotos,
  onCancelAnalysis,
  onDetectFaces,
  onCancelFaceDetection,
  onIndexSemantic,
  onCancelSemanticIndex,
  onAnalyzeFolderPathMetadata,
  onCancelPathAnalysis,
  onDismiss,
}: FolderAnalysisMenuSectionProps): ReactElement {
  const aiStatus = useDesktopStore((s) => s.aiStatus);
  const faceStatus = useDesktopStore((s) => s.faceStatus);
  const semanticIndexStatus = useDesktopStore((s) => s.semanticIndexStatus);
  const pathExtractionUseLlm = useDesktopStore((s) => s.pathExtractionSettings.useLlm);
  const pathAnalysisStatus = useDesktopStore((s) => s.pathAnalysisStatus);

  const detectFacesInVideoFiles = useDesktopStore((s) => s.faceDetectionSettings.detectFacesInVideoFiles);
  const [faceMenuOpen, setFaceMenuOpen] = useState(false);
  const [faceIncludeSubfolders, setFaceIncludeSubfolders] = useState(true);
  const [faceOverrideExisting, setFaceOverrideExisting] = useState(false);
  const [faceIncludeVideos, setFaceIncludeVideos] = useState(detectFacesInVideoFiles);

  useEffect(() => {
    setFaceIncludeVideos(detectFacesInVideoFiles);
  }, [detectFacesInVideoFiles]);
  const [photoAiMenuOpen, setPhotoAiMenuOpen] = useState(false);
  const [aiIncludeSubfolders, setAiIncludeSubfolders] = useState(true);
  const [aiOverrideExisting, setAiOverrideExisting] = useState(false);
  const [semanticMenuOpen, setSemanticMenuOpen] = useState(false);
  const [semanticIncludeSubfolders, setSemanticIncludeSubfolders] = useState(true);
  const [semanticOverrideExisting, setSemanticOverrideExisting] = useState(false);
  const [pathMenuOpen, setPathMenuOpen] = useState(false);
  const [pathIncludeSubfolders, setPathIncludeSubfolders] = useState(true);

  const isAnalyzing = aiStatus === "running";
  const isDetectingFaces = faceStatus === "running";
  const isSemanticIndexing = semanticIndexStatus === "running";
  const isPathAnalysisRunning = pathAnalysisStatus === "running";
  const hasTargetFolder = Boolean(targetFolderPath);

  return (
    <>
      <div className={analysisMenuRowClass}>
        <button type="button" className={analysisMenuRowLabelClass} onClick={() => setSemanticMenuOpen((v) => !v)}>
          <ChevronRight
            size={14}
            className={cn(
              "shrink-0 transition-transform duration-150 ease-in-out",
              semanticMenuOpen && "rotate-90",
            )}
            aria-hidden="true"
          />
          {UI_TEXT.semanticIndexTitle}
        </button>
        <button
          type="button"
          className={cn(analysisMenuRunButtonClass(isSemanticIndexing), "face-detect-play-btn")}
          disabled={!hasTargetFolder}
          title={isSemanticIndexing ? UI_TEXT.cancelSemanticIndex : "Start AI search indexing"}
          onClick={() => {
            if (isSemanticIndexing) {
              onCancelSemanticIndex();
              onDismiss?.();
            } else if (targetFolderPath) {
              onIndexSemantic(targetFolderPath, semanticIncludeSubfolders, semanticOverrideExisting);
              onDismiss?.();
            }
          }}
        >
          {isSemanticIndexing ? (
            <>
              <Loader size={14} className="animate-spin" aria-hidden="true" />
              <Pause size={14} aria-hidden="true" />
            </>
          ) : (
            <Play size={14} aria-hidden="true" />
          )}
        </button>
      </div>
      {semanticMenuOpen ? (
        <div className={analysisMenuOptionsClass}>
          <label className={analysisMenuOptionClass}>
            <span>Include sub-folders</span>
            <input
              type="checkbox"
              className={analysisMenuCheckboxClass}
              checked={semanticIncludeSubfolders}
              disabled={isSemanticIndexing}
              onChange={(e) => setSemanticIncludeSubfolders(e.target.checked)}
            />
          </label>
          <label className={analysisMenuOptionClass}>
            <span>Override existing</span>
            <input
              type="checkbox"
              className={analysisMenuCheckboxClass}
              checked={semanticOverrideExisting}
              disabled={isSemanticIndexing}
              onChange={(e) => setSemanticOverrideExisting(e.target.checked)}
            />
          </label>
        </div>
      ) : null}
      <div className={analysisMenuRowClass}>
        <button type="button" className={analysisMenuRowLabelClass} onClick={() => setFaceMenuOpen((v) => !v)}>
          <ChevronRight
            size={14}
            className={cn(
              "shrink-0 transition-transform duration-150 ease-in-out",
              faceMenuOpen && "rotate-90",
            )}
            aria-hidden="true"
          />
          {UI_TEXT.faceDetection}
        </button>
        <button
          type="button"
          className={cn(analysisMenuRunButtonClass(isDetectingFaces), "face-detect-play-btn")}
          disabled={!hasTargetFolder}
          title={isDetectingFaces ? UI_TEXT.cancelFaceDetection : "Start face detection"}
          onClick={() => {
            if (isDetectingFaces) {
              onCancelFaceDetection();
              onDismiss?.();
            } else if (targetFolderPath) {
              onDetectFaces(targetFolderPath, faceIncludeSubfolders, faceOverrideExisting, {
                includeVideos: faceIncludeVideos,
              });
              onDismiss?.();
            }
          }}
        >
          {isDetectingFaces ? (
            <>
              <Loader size={14} className="animate-spin" aria-hidden="true" />
              <Pause size={14} aria-hidden="true" />
            </>
          ) : (
            <Play size={14} aria-hidden="true" />
          )}
        </button>
      </div>
      {faceMenuOpen ? (
        <div className={analysisMenuOptionsClass}>
          <label className={analysisMenuOptionClass}>
            <span>Include sub-folders</span>
            <input
              type="checkbox"
              className={analysisMenuCheckboxClass}
              checked={faceIncludeSubfolders}
              disabled={isDetectingFaces}
              onChange={(e) => setFaceIncludeSubfolders(e.target.checked)}
            />
          </label>
          <label className={analysisMenuOptionClass}>
            <span>Override existing</span>
            <input
              type="checkbox"
              className={analysisMenuCheckboxClass}
              checked={faceOverrideExisting}
              disabled={isDetectingFaces}
              onChange={(e) => setFaceOverrideExisting(e.target.checked)}
            />
          </label>
          <label className={analysisMenuOptionClass}>
            <span>{UI_TEXT.faceDetectionIncludeVideos}</span>
            <input
              type="checkbox"
              className={analysisMenuCheckboxClass}
              checked={faceIncludeVideos}
              disabled={isDetectingFaces}
              onChange={(e) => setFaceIncludeVideos(e.target.checked)}
            />
          </label>
        </div>
      ) : null}
      <div className={cn("photo-ai-row", analysisMenuRowClass)}>
        <button type="button" className={analysisMenuRowLabelClass} onClick={() => setPhotoAiMenuOpen((v) => !v)}>
          <ChevronRight
            size={14}
            className={cn(
              "shrink-0 transition-transform duration-150 ease-in-out",
              photoAiMenuOpen && "rotate-90",
            )}
            aria-hidden="true"
          />
          {UI_TEXT.photoAIAnalysis}
        </button>
        <button
          type="button"
          className={cn(analysisMenuRunButtonClass(isAnalyzing), "face-detect-play-btn")}
          disabled={!hasTargetFolder}
          title={isAnalyzing ? UI_TEXT.cancelPhotoAnalysis : "Start Analysis and data extraction"}
          onClick={() => {
            if (isAnalyzing) {
              onCancelAnalysis();
              onDismiss?.();
            } else if (targetFolderPath) {
              onAnalyzePhotos(targetFolderPath, aiIncludeSubfolders, aiOverrideExisting);
              onDismiss?.();
            }
          }}
        >
          {isAnalyzing ? (
            <>
              <Loader size={14} className="animate-spin" aria-hidden="true" />
              <Pause size={14} aria-hidden="true" />
            </>
          ) : (
            <Play size={14} aria-hidden="true" />
          )}
        </button>
      </div>
      {photoAiMenuOpen ? (
        <div className={analysisMenuOptionsClass}>
          <label className={analysisMenuOptionClass}>
            <span>Include sub-folders</span>
            <input
              type="checkbox"
              className={analysisMenuCheckboxClass}
              checked={aiIncludeSubfolders}
              disabled={isAnalyzing}
              onChange={(event) => setAiIncludeSubfolders(event.target.checked)}
            />
          </label>
          <label className={analysisMenuOptionClass}>
            <span>Override existing</span>
            <input
              type="checkbox"
              className={analysisMenuCheckboxClass}
              checked={aiOverrideExisting}
              disabled={isAnalyzing}
              onChange={(event) => setAiOverrideExisting(event.target.checked)}
            />
          </label>
        </div>
      ) : null}
      {pathExtractionUseLlm && onAnalyzeFolderPathMetadata && onCancelPathAnalysis ? (
        <>
          <div className={analysisMenuRowClass}>
            <button type="button" className={analysisMenuRowLabelClass} onClick={() => setPathMenuOpen((v) => !v)}>
              <ChevronRight
                size={14}
                className={cn(
                  "shrink-0 transition-transform duration-150 ease-in-out",
                  pathMenuOpen && "rotate-90",
                )}
                aria-hidden="true"
              />
              {UI_TEXT.pathAnalysisMenuTitle}
            </button>
            <button
              type="button"
              className={cn(analysisMenuRunButtonClass(isPathAnalysisRunning), "face-detect-play-btn")}
              disabled={!hasTargetFolder}
              title={isPathAnalysisRunning ? "Cancel path metadata extraction" : "Start path metadata (LLM)"}
              onClick={() => {
                if (isPathAnalysisRunning) {
                  onCancelPathAnalysis();
                  onDismiss?.();
                } else if (targetFolderPath) {
                  onAnalyzeFolderPathMetadata(targetFolderPath, pathIncludeSubfolders);
                  onDismiss?.();
                }
              }}
            >
              {isPathAnalysisRunning ? (
                <>
                  <Loader size={14} className="animate-spin" aria-hidden="true" />
                  <Pause size={14} aria-hidden="true" />
                </>
              ) : (
                <Play size={14} aria-hidden="true" />
              )}
            </button>
          </div>
          {pathMenuOpen ? (
            <div className={analysisMenuOptionsClass}>
              <label className={analysisMenuOptionClass}>
                <span>Include sub-folders</span>
                <input
                  type="checkbox"
                  className={analysisMenuCheckboxClass}
                  checked={pathIncludeSubfolders}
                  disabled={isPathAnalysisRunning}
                  onChange={(e) => setPathIncludeSubfolders(e.target.checked)}
                />
              </label>
            </div>
          ) : null}
        </>
      ) : null}
      <FolderSpeechMenuRow targetFolderPath={targetFolderPath} onDismiss={onDismiss} />
    </>
  );
}
