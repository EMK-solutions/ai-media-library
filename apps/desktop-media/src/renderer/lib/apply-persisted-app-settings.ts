import type { AppSettings } from "../../shared/ipc";
import { DEFAULT_PHOTO_ANALYSIS_SETTINGS, DEFAULT_SPEECH_ANALYSIS_SETTINGS } from "../../shared/ipc";
import { refreshFolderStatusProgress } from "../hooks/ipc-binding-helpers";
import type { DesktopStore } from "../stores/desktop-store";

function cloneGuidedExperience(settings: AppSettings["guidedExperience"]): AppSettings["guidedExperience"] {
  return {
    helpTopics: { ...settings.helpTopics },
    ...(settings.productIntro !== undefined ? { productIntro: { ...settings.productIntro } } : {}),
    ...(settings.milestones !== undefined ? { milestones: { ...settings.milestones } } : {}),
  };
}

/**
 * Applies settings read from the main process (or written there) to the desktop Zustand store.
 * Used on startup and after every successful `saveSettings` so the store cannot drift from disk.
 */
export function applyPersistedAppSettingsToStore(store: DesktopStore, settings: AppSettings): void {
  store.setState((s) => {
    s.clientId = settings.clientId;
    s.libraryRoots = settings.libraryRoots;
    s.sidebarCollapsed = settings.sidebarCollapsed;
    s.navigationPanel = settings.navigationPanel;
    s.hideAdvancedSettings = settings.hideAdvancedSettings;
    s.wrongImageRotationDetectionSettings = settings.wrongImageRotationDetection;
    s.faceDetectionSettings = settings.faceDetection;
    s.photoAnalysisSettings = {
      ...DEFAULT_PHOTO_ANALYSIS_SETTINGS,
      ...(settings.photoAnalysis ?? {}),
    };
    if (settings.photoAnalysis?.model) {
      s.aiSelectedModel = settings.photoAnalysis.model;
    }
    s.speechAnalysisSettings = {
      ...DEFAULT_SPEECH_ANALYSIS_SETTINGS,
      ...(settings.speechAnalysis ?? {}),
    };
    s.folderScanningSettings = settings.folderScanning;
    s.smartAlbumSettings = settings.smartAlbums;
    s.aiImageSearchSettings = settings.aiImageSearch;
    s.mediaViewerSettings = settings.mediaViewer;
    s.tvBroadcastSettings = settings.tvBroadcast;
    s.pathExtractionSettings = settings.pathExtraction;
    s.aiInferencePreferredGpuId = settings.aiInferencePreferredGpuId;
    s.pipelineConcurrencySettings = settings.pipelineConcurrency;
    s.guidedExperienceSettings = cloneGuidedExperience(settings.guidedExperience);
    s.persistedSettingsHydrated = true;
  });
  void refreshFolderStatusProgress(store);
}
