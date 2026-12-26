import type { StateCreator } from "zustand";
import type { FolderStatusProgress } from "../../shared/folder-status";
import {
  type AiInferenceGpuOption,
  DEFAULT_AI_IMAGE_SEARCH_SETTINGS,
  DEFAULT_FACE_DETECTION_SETTINGS,
  DEFAULT_FOLDER_SCANNING_SETTINGS,
  DEFAULT_MEDIA_VIEWER_SETTINGS,
  DEFAULT_TV_BROADCAST_SETTINGS,
  DEFAULT_PATH_EXTRACTION_SETTINGS,
  DEFAULT_PHOTO_ANALYSIS_SETTINGS,
  DEFAULT_SPEECH_ANALYSIS_SETTINGS,
  DEFAULT_SMART_ALBUM_SETTINGS,
  DEFAULT_WRONG_IMAGE_ROTATION_DETECTION_SETTINGS,
  type AiImageSearchSettings,
  type FaceDetectionSettings,
  type FolderAnalysisStatus,
  type FolderNode,
  type FolderScanningSettings,
  type MediaViewerSettings,
  type TvBroadcastSettings,
  type FolderSummaryCardId,
  type GeocoderInitStatus,
  type PathExtractionSettings,
  type PhotoAnalysisSettings,
  type SpeechAnalysisSettings,
  type SmartAlbumSettings,
  type WrongImageRotationDetectionSettings,
} from "../../shared/ipc";
import {
  CURRENT_PRODUCT_INTRO_SCHEMA_VERSION,
  DEFAULT_GUIDED_EXPERIENCE_SETTINGS,
  type GuidedExperienceSettings,
  type GuidedHelpTopicId,
  type ProductWelcomeDeckVariant,
} from "../../shared/guided-experience-types";
import {
  DEFAULT_NAVIGATION_PANEL_SETTINGS,
  sameNavigationPanelSettings,
  type NavigationPanelSettings,
} from "../../shared/navigation-panel-settings";
import type { ClosedFolderDashboard } from "../types/folder-ai-summary-types";
import {
  DEFAULT_PIPELINE_CONCURRENCY,
  type PipelineConcurrencyConfig,
} from "../../shared/pipeline-types";

export interface MetadataScanCompletionSignal {
  jobId: string;
  folderPath: string;
  recursive: boolean;
  completedAt: string;
  changed: boolean;
  foldersTouched: string[];
}

export interface AiPipelineCompletionSignal {
  jobId: string;
  folderPath: string;
  kind: "photo" | "face" | "semantic" | "rotation" | "path-llm" | "geo" | "speech";
  completedAt: string;
  /** Dashboard cards this completion should reload. Absent means refresh the coverage already on screen. */
  cards?: FolderSummaryCardId[];
}

export interface DesktopSlice {
  clientId: string;
  libraryRoots: string[];
  hideAdvancedSettings: boolean;
  navigationPanel: NavigationPanelSettings;
  expandedFolders: Set<string>;
  selectedFolder: string | null;
  childrenByPath: Record<string, FolderNode[]>;
  folderAnalysisByPath: Record<string, FolderAnalysisStatus>;
  /** Counts of the selected folder status jobs per folder with its subfolders (marks in the folder tree). */
  folderStatusProgressByPath: Record<string, FolderStatusProgress>;
  /** The last query of the counts failed. Folders without counts show no mark instead of the loading mark. */
  folderStatusUnavailable: boolean;

  lastMetadataScanCompletion: MetadataScanCompletionSignal | null;
  lastAiPipelineCompletion: AiPipelineCompletionSignal | null;

  isFolderLoading: boolean;
  faceDetectionSettings: FaceDetectionSettings;
  wrongImageRotationDetectionSettings: WrongImageRotationDetectionSettings;
  photoAnalysisSettings: PhotoAnalysisSettings;
  speechAnalysisSettings: SpeechAnalysisSettings;
  folderScanningSettings: FolderScanningSettings;
  /** Session only. A dashboard opened again in the other layout returns to these tabs. */
  closedFolderDashboard: ClosedFolderDashboard | null;
  setClosedFolderDashboard: (dashboard: ClosedFolderDashboard) => void;
  smartAlbumSettings: SmartAlbumSettings;
  aiImageSearchSettings: AiImageSearchSettings;
  mediaViewerSettings: MediaViewerSettings;
  tvBroadcastSettings: TvBroadcastSettings;
  pathExtractionSettings: PathExtractionSettings;
  aiInferencePreferredGpuId: string | null;
  /** Per-group concurrency limits for the new pipeline scheduler. */
  pipelineConcurrencySettings: PipelineConcurrencyConfig;
  /** Mirrors `AppSettings.guidedExperience` (help wizard dismissal, future onboarding). */
  guidedExperienceSettings: GuidedExperienceSettings;
  /**
   * Set true after the first `applyPersistedAppSettingsToStore` from disk/main.
   * Used to avoid auto-opening guided help before settings hydration.
   */
  persistedSettingsHydrated: boolean;
  /** The first read of the settings failed, so the app goes on with the defaults and saves nothing. */
  settingsReadFailed: boolean;
  aiInferenceGpuOptions: AiInferenceGpuOption[];
  faceModelDownload: {
    visible: boolean;
    message: string;
    filename: string | null;
    percent: number | null;
    downloadedBytes: number | null;
    totalBytes: number | null;
    status: "idle" | "running" | "completed" | "failed";
    error: string | null;
    durationMs: number | null;
  };

  /** LLM path metadata extraction (folder menu). */
  pathAnalysisJobId: string | null;
  pathAnalysisStatus: "idle" | "running" | "completed";
  /** Files that worked. `pathAnalysisFailed` is known when the job ends. */
  pathAnalysisProcessed: number;
  pathAnalysisFailed: number;
  pathAnalysisTotal: number;
  pathAnalysisFolderPath: string | null;
  pathAnalysisPanelVisible: boolean;
  /** The job could not start. */
  pathAnalysisError: string | null;

  imageRotationJobId: string | null;
  imageRotationStatus: "idle" | "running" | "completed" | "cancelled" | "failed";
  imageRotationProcessed: number;
  imageRotationTotal: number;
  imageRotationWronglyRotated: number;
  imageRotationSkipped: number;
  imageRotationFailed: number;
  imageRotationFolderPath: string | null;
  imageRotationError: string | null;
  imageRotationPanelVisible: boolean;

  geocoderInitStatus: GeocoderInitStatus;
  geocoderInitError: string | null;
  geocoderInitProgressPercent: number | null;
  geocoderInitProgressLabel: string | null;
  geocoderInitPanelVisible: boolean;
  /** Successful geocoder init shown under Pipeline queue → Completed until dismissed. */
  geocoderInitRecentCompletionAt: string | null;

  /** Background job: live similar-untyped face counts for People list (paginated tags). */
  similarUntaggedCountsJobId: string | null;
  similarUntaggedCountsStatus: "idle" | "running" | "completed" | "cancelled" | "failed";
  similarUntaggedCountsProcessed: number;
  similarUntaggedCountsTotal: number;
  similarUntaggedCountsByTagId: Record<string, number>;
  similarUntaggedCountsError: string | null;
  similarUntaggedCountsPanelVisible: boolean;
  /** Ephemeral UI: show welcome slides from Settings without marking `productIntro` complete. */
  productWelcomePreviewOpen: boolean;
  /** When set, the welcome deck opens on this slide id. */
  productWelcomeInitialSlideId: string | null;

  setLibraryRoots: (roots: string[]) => void;
  setHideAdvancedSettings: (hide: boolean) => void;
  /** Changes nothing for equal values, because the panel may write what is already stored. */
  setNavigationPanel: (next: NavigationPanelSettings) => void;
  addLibraryRoot: (root: string) => void;
  removeLibraryRoot: (root: string) => void;
  setExpandedFolders: (folders: Set<string>) => void;
  toggleFolderExpand: (path: string) => void;
  selectFolder: (path: string | null) => void;
  setChildrenByPath: (path: string, children: FolderNode[]) => void;
  setFolderAnalysisByPath: (statuses: Record<string, FolderAnalysisStatus>) => void;
  updateFolderAnalysis: (path: string, status: FolderAnalysisStatus) => void;
  setLastMetadataScanCompletion: (payload: MetadataScanCompletionSignal) => void;
  setLastAiPipelineCompletion: (payload: AiPipelineCompletionSignal) => void;
  setFolderLoading: (loading: boolean) => void;
  setFaceDetectionSettings: (settings: FaceDetectionSettings) => void;
  setWrongImageRotationDetectionSettings: (settings: WrongImageRotationDetectionSettings) => void;
  updateWrongImageRotationDetectionSetting: <K extends keyof WrongImageRotationDetectionSettings>(
    key: K,
    value: WrongImageRotationDetectionSettings[K],
  ) => void;
  updateFaceDetectionSetting: <K extends keyof FaceDetectionSettings>(
    key: K,
    value: FaceDetectionSettings[K],
  ) => void;
  resetFaceDetectionOnlySettings: () => void;
  resetFaceRecognitionOnlySettings: () => void;
  setPhotoAnalysisSettings: (settings: PhotoAnalysisSettings) => void;
  updatePhotoAnalysisSetting: <K extends keyof PhotoAnalysisSettings>(
    key: K,
    value: PhotoAnalysisSettings[K],
  ) => void;
  resetPhotoAnalysisSettings: () => void;
  setFolderScanningSettings: (settings: FolderScanningSettings) => void;
  updateFolderScanningSetting: <K extends keyof FolderScanningSettings>(
    key: K,
    value: FolderScanningSettings[K],
  ) => void;
  resetFolderScanningSettings: () => void;
  setSpeechAnalysisSettings: (settings: SpeechAnalysisSettings) => void;
  updateSpeechAnalysisSetting: <K extends keyof SpeechAnalysisSettings>(
    key: K,
    value: SpeechAnalysisSettings[K],
  ) => void;
  setSmartAlbumSettings: (settings: SmartAlbumSettings) => void;
  updateSmartAlbumSetting: <K extends keyof SmartAlbumSettings>(
    key: K,
    value: SmartAlbumSettings[K],
  ) => void;
  resetSmartAlbumSettings: () => void;
  setAiImageSearchSettings: (settings: AiImageSearchSettings) => void;
  updateAiImageSearchSetting: <K extends keyof AiImageSearchSettings>(
    key: K,
    value: AiImageSearchSettings[K],
  ) => void;
  resetAiImageSearchSettings: () => void;
  setMediaViewerSettings: (settings: MediaViewerSettings) => void;
  updateMediaViewerSetting: <K extends keyof MediaViewerSettings>(
    key: K,
    value: MediaViewerSettings[K],
  ) => void;
  resetMediaViewerSettings: () => void;
  setTvBroadcastSettings: (settings: TvBroadcastSettings) => void;
  updateTvBroadcastSetting: <K extends keyof TvBroadcastSettings>(
    key: K,
    value: TvBroadcastSettings[K],
  ) => void;
  resetTvBroadcastSettings: () => void;
  setPathExtractionSettings: (settings: PathExtractionSettings) => void;
  updatePathExtractionSetting: <K extends keyof PathExtractionSettings>(
    key: K,
    value: PathExtractionSettings[K],
  ) => void;
  resetPathExtractionSettings: () => void;
  setAiInferencePreferredGpuId: (gpuId: string | null) => void;
  setAiInferenceGpuOptions: (options: AiInferenceGpuOption[]) => void;

  markGuidedHelpTopicWizardDismissed: (topicId: GuidedHelpTopicId) => void;
  markProductIntroWizardDismissed: (deckVariant: ProductWelcomeDeckVariant) => void;

  setGeocoderInitStatus: (
    status: GeocoderInitStatus,
    error?: string,
    progressPercent?: number | null,
    progressLabel?: string | null,
  ) => void;
  setGeocoderInitPanelVisible: (visible: boolean) => void;
  dismissGeocoderRecentCompletion: () => void;
  setImageRotationPanelVisible: (visible: boolean) => void;

  resetSimilarUntaggedCountsJob: () => void;
  setSimilarUntaggedCountsPanelVisible: (visible: boolean) => void;

  setProductWelcomePreviewOpen: (open: boolean) => void;
  openProductWelcomeAtSlide: (slideId: string) => void;
}

export const createDesktopSlice: StateCreator<DesktopSlice, [["zustand/immer", never]]> = (set) => ({
  clientId: "",
  libraryRoots: [],
  hideAdvancedSettings: true,
  navigationPanel: { ...DEFAULT_NAVIGATION_PANEL_SETTINGS },
  expandedFolders: new Set<string>(),
  selectedFolder: null,
  childrenByPath: {},
  folderAnalysisByPath: {},
  folderStatusProgressByPath: {},
  folderStatusUnavailable: false,
  lastMetadataScanCompletion: null,
  lastAiPipelineCompletion: null,
  isFolderLoading: false,
  faceDetectionSettings: { ...DEFAULT_FACE_DETECTION_SETTINGS },
  wrongImageRotationDetectionSettings: { ...DEFAULT_WRONG_IMAGE_ROTATION_DETECTION_SETTINGS },
  photoAnalysisSettings: { ...DEFAULT_PHOTO_ANALYSIS_SETTINGS },
  speechAnalysisSettings: { ...DEFAULT_SPEECH_ANALYSIS_SETTINGS },
  folderScanningSettings: { ...DEFAULT_FOLDER_SCANNING_SETTINGS },
  closedFolderDashboard: null,
  smartAlbumSettings: { ...DEFAULT_SMART_ALBUM_SETTINGS },
  aiImageSearchSettings: { ...DEFAULT_AI_IMAGE_SEARCH_SETTINGS },
  mediaViewerSettings: { ...DEFAULT_MEDIA_VIEWER_SETTINGS },
  tvBroadcastSettings: { ...DEFAULT_TV_BROADCAST_SETTINGS },
  pathExtractionSettings: { ...DEFAULT_PATH_EXTRACTION_SETTINGS },
  aiInferencePreferredGpuId: null,
  pipelineConcurrencySettings: {
    groupLimits: { ...DEFAULT_PIPELINE_CONCURRENCY.groupLimits },
    perPipelineGroupOverride: DEFAULT_PIPELINE_CONCURRENCY.perPipelineGroupOverride,
  },
  guidedExperienceSettings: { ...DEFAULT_GUIDED_EXPERIENCE_SETTINGS, helpTopics: {} },
  persistedSettingsHydrated: false,
  settingsReadFailed: false,
  aiInferenceGpuOptions: [],
  faceModelDownload: {
    visible: false,
    message: "",
    filename: null,
    percent: null,
    downloadedBytes: null,
    totalBytes: null,
    status: "idle",
    error: null,
    durationMs: null,
  },

  pathAnalysisJobId: null,
  pathAnalysisStatus: "idle",
  pathAnalysisProcessed: 0,
  pathAnalysisFailed: 0,
  pathAnalysisTotal: 0,
  pathAnalysisFolderPath: null,
  pathAnalysisPanelVisible: false,
  pathAnalysisError: null,

  imageRotationJobId: null,
  imageRotationStatus: "idle",
  imageRotationProcessed: 0,
  imageRotationTotal: 0,
  imageRotationWronglyRotated: 0,
  imageRotationSkipped: 0,
  imageRotationFailed: 0,
  imageRotationFolderPath: null,
  imageRotationError: null,
  imageRotationPanelVisible: false,

  geocoderInitStatus: "idle",
  geocoderInitError: null,
  geocoderInitProgressPercent: null,
  geocoderInitProgressLabel: null,
  geocoderInitPanelVisible: false,
  geocoderInitRecentCompletionAt: null,

  similarUntaggedCountsJobId: null,
  similarUntaggedCountsStatus: "idle",
  similarUntaggedCountsProcessed: 0,
  similarUntaggedCountsTotal: 0,
  similarUntaggedCountsByTagId: {},
  similarUntaggedCountsError: null,
  similarUntaggedCountsPanelVisible: false,
  productWelcomePreviewOpen: false,
  productWelcomeInitialSlideId: null,

  setLibraryRoots: (roots) =>
    set((state) => {
      state.libraryRoots = roots;
    }),

  setHideAdvancedSettings: (hide) =>
    set((state) => {
      state.hideAdvancedSettings = hide;
    }),

  setNavigationPanel: (next) =>
    set((state) => {
      if (!sameNavigationPanelSettings(state.navigationPanel, next)) state.navigationPanel = next;
    }),

  addLibraryRoot: (root) =>
    set((state) => {
      if (!state.libraryRoots.includes(root)) {
        state.libraryRoots.push(root);
      }
    }),

  removeLibraryRoot: (root) =>
    set((state) => {
      state.libraryRoots = state.libraryRoots.filter((libraryRoot) => libraryRoot !== root);
    }),

  setExpandedFolders: (folders) =>
    set((state) => {
      state.expandedFolders = folders;
    }),

  toggleFolderExpand: (path) =>
    set((state) => {
      if (state.expandedFolders.has(path)) {
        state.expandedFolders.delete(path);
      } else {
        state.expandedFolders.add(path);
      }
    }),

  selectFolder: (path) =>
    set((state) => {
      state.selectedFolder = path;
    }),

  setChildrenByPath: (path, children) =>
    set((state) => {
      state.childrenByPath[path] = children;
    }),

  setFolderAnalysisByPath: (statuses) =>
    set((state) => {
      state.folderAnalysisByPath = statuses;
    }),

  updateFolderAnalysis: (path, status) =>
    set((state) => {
      state.folderAnalysisByPath[path] = status;
    }),

  setLastMetadataScanCompletion: (payload) =>
    set((state) => {
      state.lastMetadataScanCompletion = payload;
    }),

  setLastAiPipelineCompletion: (payload) =>
    set((state) => {
      state.lastAiPipelineCompletion = payload;
    }),

  setFolderLoading: (loading) =>
    set((state) => {
      state.isFolderLoading = loading;
    }),

  setFaceDetectionSettings: (settings) =>
    set((state) => {
      state.faceDetectionSettings = settings;
    }),

  setWrongImageRotationDetectionSettings: (settings) =>
    set((state) => {
      state.wrongImageRotationDetectionSettings = settings;
    }),

  updateWrongImageRotationDetectionSetting: (key, value) =>
    set((state) => {
      state.wrongImageRotationDetectionSettings[key] = value;
    }),

  updateFaceDetectionSetting: (key, value) =>
    set((state) => {
      state.faceDetectionSettings[key] = value;
    }),

  resetFaceDetectionOnlySettings: () =>
    set((state) => {
      state.faceDetectionSettings.detectorModel =
        DEFAULT_FACE_DETECTION_SETTINGS.detectorModel;
      state.faceDetectionSettings.detectFacesInVideoFiles =
        DEFAULT_FACE_DETECTION_SETTINGS.detectFacesInVideoFiles;
      state.faceDetectionSettings.videoFaceSampleIntervalSec =
        DEFAULT_FACE_DETECTION_SETTINGS.videoFaceSampleIntervalSec;
      state.faceDetectionSettings.minConfidenceThreshold =
        DEFAULT_FACE_DETECTION_SETTINGS.minConfidenceThreshold;
      state.faceDetectionSettings.minFaceBoxShortSideRatio =
        DEFAULT_FACE_DETECTION_SETTINGS.minFaceBoxShortSideRatio;
      state.faceDetectionSettings.faceBoxOverlapMergeRatio =
        DEFAULT_FACE_DETECTION_SETTINGS.faceBoxOverlapMergeRatio;
      state.faceDetectionSettings.mainSubjectMinSizeRatioToLargest =
        DEFAULT_FACE_DETECTION_SETTINGS.mainSubjectMinSizeRatioToLargest;
      state.faceDetectionSettings.mainSubjectMinImageAreaRatio =
        DEFAULT_FACE_DETECTION_SETTINGS.mainSubjectMinImageAreaRatio;
      state.faceDetectionSettings.preserveTaggedFacesMinIoU =
        DEFAULT_FACE_DETECTION_SETTINGS.preserveTaggedFacesMinIoU;
      state.faceDetectionSettings.keepUnmatchedTaggedFaces =
        DEFAULT_FACE_DETECTION_SETTINGS.keepUnmatchedTaggedFaces;
      state.faceDetectionSettings.imageOrientationDetection = {
        ...DEFAULT_FACE_DETECTION_SETTINGS.imageOrientationDetection,
      };
      state.faceDetectionSettings.faceLandmarkRefinement = {
        ...DEFAULT_FACE_DETECTION_SETTINGS.faceLandmarkRefinement,
      };
      state.faceDetectionSettings.faceAgeGenderDetection = {
        ...DEFAULT_FACE_DETECTION_SETTINGS.faceAgeGenderDetection,
      };
    }),

  resetFaceRecognitionOnlySettings: () =>
    set((state) => {
      state.faceDetectionSettings.faceRecognitionSimilarityThreshold =
        DEFAULT_FACE_DETECTION_SETTINGS.faceRecognitionSimilarityThreshold;
      state.faceDetectionSettings.faceGroupPairwiseSimilarityThreshold =
        DEFAULT_FACE_DETECTION_SETTINGS.faceGroupPairwiseSimilarityThreshold;
      state.faceDetectionSettings.faceGroupMinSize =
        DEFAULT_FACE_DETECTION_SETTINGS.faceGroupMinSize;
    }),

  setPhotoAnalysisSettings: (settings) =>
    set((state) => {
      state.photoAnalysisSettings = settings;
    }),

  updatePhotoAnalysisSetting: (key, value) =>
    set((state) => {
      state.photoAnalysisSettings[key] = value;
    }),

  resetPhotoAnalysisSettings: () =>
    set((state) => {
      state.photoAnalysisSettings = { ...DEFAULT_PHOTO_ANALYSIS_SETTINGS };
    }),

  setFolderScanningSettings: (settings) =>
    set((state) => {
      state.folderScanningSettings = settings;
    }),

  setClosedFolderDashboard: (dashboard) =>
    set((state) => {
      state.closedFolderDashboard = dashboard;
    }),

  updateFolderScanningSetting: (key, value) =>
    set((state) => {
      state.folderScanningSettings[key] = value;
    }),

  resetFolderScanningSettings: () =>
    set((state) => {
      state.folderScanningSettings = { ...DEFAULT_FOLDER_SCANNING_SETTINGS };
    }),

  setSpeechAnalysisSettings: (settings) =>
    set((state) => {
      state.speechAnalysisSettings = settings;
    }),

  updateSpeechAnalysisSetting: (key, value) =>
    set((state) => {
      state.speechAnalysisSettings[key] = value;
    }),

  setSmartAlbumSettings: (settings) =>
    set((state) => {
      state.smartAlbumSettings = settings;
    }),

  updateSmartAlbumSetting: (key, value) =>
    set((state) => {
      state.smartAlbumSettings[key] = value;
    }),

  resetSmartAlbumSettings: () =>
    set((state) => {
      state.smartAlbumSettings = { ...DEFAULT_SMART_ALBUM_SETTINGS };
    }),

  setAiImageSearchSettings: (settings) =>
    set((state) => {
      state.aiImageSearchSettings = settings;
    }),

  updateAiImageSearchSetting: (key, value) =>
    set((state) => {
      state.aiImageSearchSettings[key] = value;
    }),

  resetAiImageSearchSettings: () =>
    set((state) => {
      state.aiImageSearchSettings = { ...DEFAULT_AI_IMAGE_SEARCH_SETTINGS };
    }),

  setMediaViewerSettings: (settings) =>
    set((state) => {
      state.mediaViewerSettings = settings;
    }),

  updateMediaViewerSetting: (key, value) =>
    set((state) => {
      state.mediaViewerSettings[key] = value;
    }),

  resetMediaViewerSettings: () =>
    set((state) => {
      state.mediaViewerSettings = { ...DEFAULT_MEDIA_VIEWER_SETTINGS };
    }),

  setTvBroadcastSettings: (settings) =>
    set((state) => {
      state.tvBroadcastSettings = settings;
    }),

  updateTvBroadcastSetting: (key, value) =>
    set((state) => {
      state.tvBroadcastSettings[key] = value;
    }),

  resetTvBroadcastSettings: () =>
    set((state) => {
      state.tvBroadcastSettings = { ...DEFAULT_TV_BROADCAST_SETTINGS };
    }),

  setPathExtractionSettings: (settings) =>
    set((state) => {
      state.pathExtractionSettings = settings;
    }),

  updatePathExtractionSetting: (key, value) =>
    set((state) => {
      state.pathExtractionSettings[key] = value;
    }),

  resetPathExtractionSettings: () =>
    set((state) => {
      state.pathExtractionSettings = { ...DEFAULT_PATH_EXTRACTION_SETTINGS };
    }),
  setAiInferencePreferredGpuId: (gpuId) =>
    set((state) => {
      state.aiInferencePreferredGpuId = gpuId;
    }),
  setAiInferenceGpuOptions: (options) =>
    set((state) => {
      state.aiInferenceGpuOptions = options;
    }),

  markGuidedHelpTopicWizardDismissed: (topicId) =>
    set((state) => {
      const cur = state.guidedExperienceSettings.helpTopics[topicId];
      if (cur?.helpWizardDismissed === true) {
        return;
      }
      state.guidedExperienceSettings.helpTopics[topicId] = {
        helpWizardDismissed: true,
        dismissedAt: new Date().toISOString(),
      };
    }),

  markProductIntroWizardDismissed: (deckVariant) =>
    set((state) => {
      if (state.guidedExperienceSettings.productIntro?.completed === true) {
        return;
      }
      state.guidedExperienceSettings.productIntro = {
        ...state.guidedExperienceSettings.productIntro,
        completed: true,
        version: CURRENT_PRODUCT_INTRO_SCHEMA_VERSION,
        dismissedAt: new Date().toISOString(),
        lastDeckVariant: deckVariant,
      };
    }),

  resetSimilarUntaggedCountsJob: () =>
    set((state) => {
      state.similarUntaggedCountsJobId = null;
      state.similarUntaggedCountsStatus = "idle";
      state.similarUntaggedCountsProcessed = 0;
      state.similarUntaggedCountsTotal = 0;
      state.similarUntaggedCountsError = null;
    }),

  setSimilarUntaggedCountsPanelVisible: (visible) =>
    set((state) => {
      state.similarUntaggedCountsPanelVisible = visible;
    }),

  setProductWelcomePreviewOpen: (open) =>
    set((state) => {
      state.productWelcomePreviewOpen = open;
      state.productWelcomeInitialSlideId = null;
    }),

  openProductWelcomeAtSlide: (slideId) =>
    set((state) => {
      state.productWelcomeInitialSlideId = slideId;
      state.productWelcomePreviewOpen = true;
    }),

  setGeocoderInitStatus: (status, error, progressPercent, progressLabel) =>
    set((state) => {
      state.geocoderInitStatus = status;
      state.geocoderInitError = error ?? null;
      state.geocoderInitProgressPercent = typeof progressPercent === "number" ? progressPercent : null;
      state.geocoderInitProgressLabel = progressLabel ?? null;
      if (status === "downloading" || status === "loading-cache" || status === "parsing") {
        state.geocoderInitPanelVisible = true;
        state.geocoderInitRecentCompletionAt = null;
      }
      if (status === "ready") {
        state.geocoderInitPanelVisible = false;
        state.geocoderInitRecentCompletionAt = new Date().toISOString();
      }
    }),

  setGeocoderInitPanelVisible: (visible) =>
    set((state) => {
      state.geocoderInitPanelVisible = visible;
    }),

  dismissGeocoderRecentCompletion: () =>
    set((state) => {
      state.geocoderInitRecentCompletionAt = null;
    }),

  setImageRotationPanelVisible: (visible) =>
    set((state) => {
      state.imageRotationPanelVisible = visible;
    }),
});
