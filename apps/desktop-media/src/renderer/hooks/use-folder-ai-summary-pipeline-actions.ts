import { useCallback, useState } from "react";
import { enqueueFolderAiPipeline } from "../lib/enqueue-folder-ai-pipeline";
import { enqueueSpeechRun, readSpeechModelGaps, speechPlayNeedsDownloadConfirm } from "../lib/speech-run-enqueue";
import {
  faceDetectionRunScopeFromMenu,
  type FaceDetectionMediaScope,
  type FaceDetectionRunScope,
} from "../lib/face-detection-run-scope";
import { useDesktopStoreApi } from "../stores/desktop-store";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";

interface UseFolderAiSummaryPipelineActionsParams {
  folderPath: string;
  onRunSemanticPipeline?: (folderPath: string, recursive: boolean, overrideExisting: boolean) => Promise<void> | void;
  onRunFacePipeline?: (
    folderPath: string,
    recursive: boolean,
    overrideExisting: boolean,
    scope?: FaceDetectionRunScope,
  ) => Promise<void> | void;
  onRunPhotoPipeline?: (folderPath: string, recursive: boolean, overrideExisting: boolean) => Promise<void> | void;
}

interface SpeechDownloadPrompt {
  speechMissing: boolean;
  offerTextEmbed: boolean;
  excludeTextEmbedByDefault: boolean;
  intent: "transcribe" | "search-index";
}

interface UseFolderAiSummaryPipelineActionsResult {
  actionPendingPipeline: SummaryPipelineKind | null;
  runPipelineForFolderWithSubfolders: (pipeline: SummaryPipelineKind) => Promise<void>;
  runFaceDetection: (scope: FaceDetectionMediaScope) => Promise<void>;
  speechDownloadPrompt: SpeechDownloadPrompt | null;
  confirmSpeechDownload: (excludeTextEmbed: boolean) => Promise<void>;
  cancelSpeechDownload: () => void;
}

export function useFolderAiSummaryPipelineActions({
  folderPath,
  onRunSemanticPipeline,
  onRunFacePipeline,
  onRunPhotoPipeline,
}: UseFolderAiSummaryPipelineActionsParams): UseFolderAiSummaryPipelineActionsResult {
  const store = useDesktopStoreApi();
  const [actionPendingPipeline, setActionPendingPipeline] = useState<SummaryPipelineKind | null>(null);
  const [speechDownloadPrompt, setSpeechDownloadPrompt] = useState<SpeechDownloadPrompt | null>(null);

  const markPipelineStartFailedInUi = useCallback(
    (pipeline: SummaryPipelineKind, message: string): void => {
      store.setState((s) => {
        if (pipeline === "rotation") {
          s.imageRotationStatus = "failed";
          s.imageRotationError = message;
          s.imageRotationPanelVisible = true;
        } else if (pipeline === "semantic") {
          s.semanticIndexError = message;
          s.semanticIndexStatus = "failed";
          s.semanticIndexPhase = null;
        } else if (pipeline === "face") {
          s.faceError = message;
          s.faceStatus = "failed";
        } else if (pipeline === "speech" || pipeline === "speech-index") {
          return;
        } else {
          s.aiError = message;
          s.aiStatus = "failed";
          s.aiPhase = null;
        }
      });
    },
    [store],
  );

  const runPipelineForFolderWithSubfolders = useCallback(
    async (pipeline: SummaryPipelineKind): Promise<void> => {
      if (!folderPath || actionPendingPipeline) return;
      setActionPendingPipeline(pipeline);
      try {
        if (pipeline === "rotation") {
          await enqueueFolderAiPipeline({ folderPath, pipeline: "rotation", recursive: true });
        } else if (pipeline === "semantic") {
          if (onRunSemanticPipeline) await onRunSemanticPipeline(folderPath, true, false);
          else await enqueueFolderAiPipeline({ folderPath, pipeline: "semantic", recursive: true });
        } else if (pipeline === "face") {
          if (onRunFacePipeline) await onRunFacePipeline(folderPath, true, false);
          else await enqueueFolderAiPipeline({ folderPath, pipeline: "face", recursive: true });
        } else if (pipeline === "speech") {
          const speechSettings = store.getState().speechAnalysisSettings;
          const gaps = await readSpeechModelGaps();
          if (speechPlayNeedsDownloadConfirm(speechSettings.enabled, gaps)) {
            setSpeechDownloadPrompt({
              speechMissing: !gaps.speechReady,
              offerTextEmbed: !gaps.textReady,
              excludeTextEmbedByDefault: false,
              intent: "transcribe",
            });
            return;
          }
          if (!speechSettings.enabled) store.getState().updateSpeechAnalysisSetting("enabled", true);
          await enqueueSpeechRun({
            folderPath,
            recursive: true,
            indexForSearch: store.getState().speechAnalysisSettings.indexForSearch,
            speechSettings,
          });
        } else if (pipeline === "speech-index") {
          const gaps = await readSpeechModelGaps();
          if (!gaps.textReady) {
            setSpeechDownloadPrompt({
              speechMissing: false,
              offerTextEmbed: true,
              excludeTextEmbedByDefault: false,
              intent: "search-index",
            });
            return;
          }
          await enqueueFolderAiPipeline({ folderPath, pipeline: "speech-index", recursive: true });
        } else if (onRunPhotoPipeline) {
          await onRunPhotoPipeline(folderPath, true, false);
        } else {
          await enqueueFolderAiPipeline({ folderPath, pipeline: "photo", recursive: true });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not start pipeline.";
        markPipelineStartFailedInUi(pipeline, message);
      } finally {
        setActionPendingPipeline(null);
      }
    },
    [
      actionPendingPipeline,
      folderPath,
      markPipelineStartFailedInUi,
      onRunFacePipeline,
      onRunPhotoPipeline,
      onRunSemanticPipeline,
      store,
    ],
  );

  const runFaceDetection = useCallback(
    async (scope: FaceDetectionMediaScope): Promise<void> => {
      if (!folderPath || actionPendingPipeline) return;
      setActionPendingPipeline("face");
      const faceScope = faceDetectionRunScopeFromMenu(scope);
      try {
        if (onRunFacePipeline) await onRunFacePipeline(folderPath, true, false, faceScope);
        else await enqueueFolderAiPipeline({ folderPath, pipeline: "face", recursive: true, faceScope });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not start pipeline.";
        markPipelineStartFailedInUi("face", message);
      } finally {
        setActionPendingPipeline(null);
      }
    },
    [actionPendingPipeline, folderPath, markPipelineStartFailedInUi, onRunFacePipeline],
  );

  const cancelSpeechDownload = useCallback((): void => {
    setSpeechDownloadPrompt(null);
  }, []);

  const confirmSpeechDownload = useCallback(
    async (excludeTextEmbed: boolean): Promise<void> => {
      const prompt = speechDownloadPrompt;
      if (!folderPath || !prompt) return;
      const speechSettings = store.getState().speechAnalysisSettings;
      const indexForSearch = prompt.offerTextEmbed ? !excludeTextEmbed : speechSettings.indexForSearch;
      if (prompt.intent === "transcribe") {
        store.getState().updateSpeechAnalysisSetting("enabled", true);
        store.getState().updateSpeechAnalysisSetting("indexForSearch", indexForSearch);
      }
      setSpeechDownloadPrompt(null);
      try {
        if (prompt.intent === "search-index") {
          await enqueueFolderAiPipeline({ folderPath, pipeline: "speech-index", recursive: true });
          return;
        }
        await enqueueSpeechRun({
          folderPath,
          recursive: true,
          downloadSpeechModel: prompt.speechMissing,
          downloadTextModel: prompt.offerTextEmbed && !excludeTextEmbed,
          indexForSearch,
          speechSettings,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not start video speech to text.";
        markPipelineStartFailedInUi("speech", message);
      }
    },
    [folderPath, markPipelineStartFailedInUi, speechDownloadPrompt, store],
  );

  return {
    actionPendingPipeline,
    runPipelineForFolderWithSubfolders,
    runFaceDetection,
    speechDownloadPrompt,
    confirmSpeechDownload,
    cancelSpeechDownload,
  };
}
