import type {
  AlbumItemsRequest,
  AlbumItemsResult,
  AlbumListRequest,
  ReorderAlbumMediaItemParams,
  AlbumListResult,
  AlbumMembership,
  CanonicalBoundingBox,
  FaceBeingBoundingBox,
  MediaAlbumSummary,
  ProviderRawBoundingBoxReference,
  SmartAlbumItemsRequest,
  SmartAlbumYearsRequest,
  SmartAlbumPlacesRequest,
  SmartAlbumPlacesResult,
  SmartAlbumYearsResult,
} from "@emk/shared-contracts";
import { DEFAULT_SMART_ALBUM_EXCLUDED_IMAGE_CATEGORIES } from "@emk/shared-contracts";
import type { SemanticSearchSignalMode } from "@emk/media-store";
import type { DatabaseStartupProgressEvent } from "./database-startup";
import type { PipelineDesktopApi } from "./pipeline-ipc";
import type { PipelineConcurrencyConfig } from "./pipeline-types";
import { DEFAULT_PIPELINE_CONCURRENCY } from "./pipeline-types";
import {
  DEFAULT_GUIDED_EXPERIENCE_SETTINGS,
  type GuidedExperienceSettings,
} from "./guided-experience-types";
import {
  DEFAULT_FOLDER_AI_SUMMARY_CACHE_TTL_HOURS,
  type FolderAiSummaryCacheTtlHours,
} from "./folder-ai-summary-cache";
import { DEFAULT_FOLDER_DASHBOARD_LAYOUT, type FolderDashboardLayout } from "./folder-dashboard-layout";
import { DEFAULT_FOLDER_STATUS_JOBS, type FolderStatusJobId, type FolderStatusProgress } from "./folder-status";

export type {
  GuidedExperienceSettings,
  GuidedHelpTopicId,
  GuidedHelpTopicState,
} from "./guided-experience-types";

export const IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".bmp",
  ".webp",
  ".tif",
  ".tiff",
]);

export const VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".mov",
  ".m4v",
  ".webm",
  ".mkv",
  ".avi",
]);

export type MediaKind = "image" | "video";

/** Classify catalog row kind from MIME (if known) and file path extension. Defaults to image. */
export function inferCatalogMediaKind(sourcePath: string, mimeType: string | null | undefined): MediaKind {
  const m = (mimeType ?? "").trim().toLowerCase();
  if (m.startsWith("video/")) {
    return "video";
  }
  if (m.startsWith("image/")) {
    return "image";
  }
  const lower = sourcePath.toLowerCase();
  const dot = lower.lastIndexOf(".");
  const ext = dot >= 0 ? lower.slice(dot) : "";
  if (VIDEO_EXTENSIONS.has(ext)) {
    return "video";
  }
  if (IMAGE_EXTENSIONS.has(ext)) {
    return "image";
  }
  return "image";
}

export const IPC_CHANNELS = {
  selectLibraryFolder: "media:select-library-folder",
  readFolderChildren: "media:read-folder-children",
  pruneFolderAnalysisForMissingChildren: "media:prune-folder-analysis-for-missing-children",
  /** Opens the OS file manager with the given file selected (Electron `shell.showItemInFolder`). */
  revealItemInFolder: "media:reveal-item-in-folder",
  listFolderImages: "media:list-folder-images",
  startFolderImagesStream: "media:start-folder-images-stream",
  folderImagesProgress: "media:folder-images-progress",
  listFolderMedia: "media:list-folder-media",
  startFolderMediaStream: "media:start-folder-media-stream",
  folderMediaProgress: "media:folder-media-progress",
  getSettings: "media:get-settings",
  getDatabaseLocation: "media:get-database-location",
  /** Main-process runtime flags (e.g. E2E-only UI). */
  getDesktopRuntimeFlags: "media:get-desktop-runtime-flags",
  saveSettings: "media:save-settings",
  /** Main broadcasts persisted settings after every successful save so the renderer Zustand store stays aligned with disk. */
  settingsSaved: "media:settings-saved",
  tvBroadcastStart: "media:tv-broadcast-start",
  tvBroadcastStop: "media:tv-broadcast-stop",
  tvBroadcastGetStatus: "media:tv-broadcast-get-status",
  tvBroadcastStatusChanged: "media:tv-broadcast-status-changed",
  getAiInferenceGpuOptions: "media:get-ai-inference-gpu-options",
  getFolderAnalysisStatuses: "media:get-folder-analysis-statuses",
  analyzeFolderPhotos: "media:analyze-folder-photos",
  cancelPhotoAnalysis: "media:cancel-photo-analysis",
  photoAnalysisProgress: "media:photo-analysis-progress",
  detectFolderFaces: "media:detect-folder-faces",
  cancelFaceDetection: "media:cancel-face-detection",
  faceDetectionProgress: "media:face-detection-progress",
  getFaceDetectionServiceStatus: "media:get-face-detection-service-status",
  indexFolderSemanticEmbeddings: "media:index-folder-semantic-embeddings",
  indexDescriptionEmbeddings: "media:index-description-embeddings",
  // TEMPORARY: description embedding backfill — remove after migration
  descEmbedBackfillProgress: "media:desc-embed-backfill-progress",
  cancelDescEmbedBackfill: "media:cancel-desc-embed-backfill",
  semanticSearchPhotos: "media:semantic-search-photos",
  findSimilarImages: "media:find-similar-images",
  cancelSemanticEmbeddingIndex: "media:cancel-semantic-embedding-index",
  getSemanticEmbeddingStatus: "media:get-semantic-embedding-status",
  getSemanticIndexDebugLogTail: "media:get-semantic-index-debug-log-tail",
  semanticIndexProgress: "media:semantic-index-progress",
  scanFolderMetadata: "media:scan-folder-metadata",
  cancelMetadataScan: "media:cancel-metadata-scan",
  metadataScanProgress: "media:metadata-scan-progress",
  getMediaItemsByPaths: "media:get-media-items-by-paths",
  setMediaItemStarRating: "media:set-media-item-star-rating",
  listAlbums: "media:list-albums",
  createAlbum: "media:create-album",
  updateAlbumTitle: "media:update-album-title",
  deleteAlbum: "media:delete-album",
  listAlbumItems: "media:list-album-items",
  reorderAlbumMediaItem: "media:reorder-album-media-item",
  listAlbumsForMediaItem: "media:list-albums-for-media-item",
  addMediaItemsToAlbum: "media:add-media-items-to-album",
  removeMediaItemFromAlbum: "media:remove-media-item-from-album",
  setAlbumCover: "media:set-album-cover",
  listSmartAlbumPlaces: "media:list-smart-album-places",
  listSmartAlbumYears: "media:list-smart-album-years",
  listSmartAlbumItems: "media:list-smart-album-items",
  countInvoiceReceiptDocuments: "media:count-invoice-receipt-documents",
  listInvoiceReceiptDocuments: "media:list-invoice-receipt-documents",
  /** Pushed from main → renderer after a background file-metadata write refreshes the catalog row. */
  mediaItemMetadataRefreshed: "media:media-item-metadata-refreshed",
  listPersonTags: "media:list-person-tags",
  listPersonTagsWithFaceCounts: "media:list-person-tags-with-face-counts",
  listPersonGroups: "media:list-person-groups",
  createPersonGroup: "media:create-person-group",
  setPersonTagGroups: "media:set-person-tag-groups",
  getPersonTagGroupsForTagIds: "media:get-person-tag-groups-for-tag-ids",
  updatePersonGroupName: "media:update-person-group-name",
  deletePersonGroup: "media:delete-person-group",
  listPersonTagsInGroup: "media:list-person-tags-in-group",
  getClusterPersonMatchStatsBatch: "media:get-cluster-person-match-stats-batch",
  getClusterMemberFaceIdsForPersonSimilarityFilter:
    "media:get-cluster-member-face-ids-for-person-similarity-filter",
  getSimilarUntaggedFaceCountsForTags: "media:get-similar-untagged-face-counts-for-tags",
  startSimilarUntaggedFaceCountsJob: "media:start-similar-untagged-face-counts-job",
  cancelSimilarUntaggedFaceCountsJob: "media:cancel-similar-untagged-face-counts-job",
  similarUntaggedCountsProgress: "media:similar-untagged-counts-progress",
  createPersonTag: "media:create-person-tag",
  updatePersonTagLabel: "media:update-person-tag-label",
  updatePersonTagBirthDate: "media:update-person-tag-birth-date",
  getPersonTagDeleteUsage: "media:get-person-tag-delete-usage",
  deletePersonTag: "media:delete-person-tag",
  setPersonTagPinned: "media:set-person-tag-pinned",
  listFaceInstancesForMediaItem: "media:list-face-instances-for-media-item",
  assignPersonTagToFace: "media:assign-person-tag-to-face",
  assignPersonTagsToFaces: "media:assign-person-tags-to-faces",
  refreshPersonSuggestionsForTag: "media:refresh-person-suggestions-for-tag",
  recomputePersonCentroid: "media:recompute-person-centroid",
  clearPersonTagFromFace: "media:clear-person-tag-from-face",
  deleteFaceInstance: "media:delete-face-instance",
  detectFacesForMediaItem: "media:detect-faces-for-media-item",
  embedFolderFaces: "media:embed-folder-faces",
  cancelFaceEmbedding: "media:cancel-face-embedding",
  faceEmbeddingProgress: "media:face-embedding-progress",
  getEmbeddingModelStatus: "media:get-embedding-model-status",
  getEmbeddingStats: "media:get-embedding-stats",
  searchSimilarFaces: "media:search-similar-faces",
  suggestPersonTagForFace: "media:suggest-person-tag-for-face",
  findPersonMatches: "media:find-person-matches",
  getFaceClusters: "media:get-face-clusters",
  getFaceClusteringStats: "media:get-face-clustering-stats",
  listClusterFaceIds: "media:list-cluster-face-ids",
  runFaceClustering: "media:run-face-clustering",
  cancelFaceClustering: "media:cancel-face-clustering",
  faceClusteringProgress: "media:face-clustering-progress",
  assignClusterToPerson: "media:assign-cluster-to-person",
  suggestPersonTagForCluster: "media:suggest-person-tag-for-cluster",
  suggestPersonTagsForClusters: "media:suggest-person-tags-for-clusters",
  getFaceCropPaths: "media:get-face-crop-paths",
  listFacesForPerson: "media:list-faces-for-person",
  reprocessFaceCropsAndEmbeddings: "media:reprocess-face-crops-embeddings",
  getFaceInfoByIds: "media:get-face-info-by-ids",
  getFaceToPersonCentroidSimilarities: "media:get-face-to-person-centroid-similarities",
  refreshPersonSuggestions: "media:refresh-person-suggestions",
  purgeDeletedMediaItems: "media:purge-deleted-media-items",
  purgeSoftDeletedMediaItemsByIds: "media:purge-soft-deleted-media-items-by-ids",
  getFolderAiSummaryOverview: "media:get-folder-ai-summary-overview",
  getFolderTreeScanSummary: "media:get-folder-tree-scan-summary",
  getFolderAiSummaryReport: "media:get-folder-ai-summary-report",
  getFolderFaceSummaryReport: "media:get-folder-face-summary-report",
  startFolderFaceSummaryStream: "media:start-folder-face-summary-stream",
  cancelFolderFaceSummaryStream: "media:cancel-folder-face-summary-stream",
  folderFaceSummaryProgress: "media:folder-face-summary-progress",
  startFolderSpeechSummaryStream: "media:start-folder-speech-summary-stream",
  cancelFolderSpeechSummaryStream: "media:cancel-folder-speech-summary-stream",
  folderSpeechSummaryProgress: "media:folder-speech-summary-progress",
  startFolderAiSummaryStream: "media:start-folder-ai-summary-stream",
  cancelFolderAiSummaryStream: "media:cancel-folder-ai-summary-stream",
  folderAiSummaryStreamProgress: "media:folder-ai-summary-stream-progress",
  getFolderAiFailedFiles: "media:get-folder-ai-failed-files",
  getFolderAiWronglyRotatedImages: "media:get-folder-ai-wrongly-rotated-images",
  applyWrongRotationToMediaItem: "media:apply-wrong-rotation-to-media-item",
  dismissWrongRotationSuggestion: "media:dismiss-wrong-rotation-suggestion",
  getFolderAiCoverage: "media:get-folder-ai-coverage",
  getFolderAiSummaryCache: "media:get-folder-ai-summary-cache",
  saveFolderAiSummaryCache: "media:save-folder-ai-summary-cache",
  invalidateFolderAiSummaryCache: "media:invalidate-folder-ai-summary-cache",
  getFolderAiRollupsBatch: "media:get-folder-ai-rollups-batch",
  getFolderStatusProgress: "media:get-folder-status-progress",
  detectFolderImageRotation: "media:detect-folder-image-rotation",
  cancelImageRotationDetection: "media:cancel-image-rotation-detection",
  imageRotationProgress: "media:image-rotation-progress",
  faceModelDownloadProgress: "media:face-model-download-progress",
  databaseStartupProgress: "app:database-startup-progress",
  getDatabaseStartupStatus: "app:get-database-startup-status",
  ensureDetectorModel: "media:ensure-detector-model",
  /**
   * Ensure an auxiliary face-pipeline ONNX model (orientation classifier,
   * landmark refiner, or age/gender estimator) is on disk. Emits progress
   * on the shared `faceModelDownloadProgress` channel.
   */
  ensureAuxModel: "media:ensure-aux-model",
  analyzeFolderPathMetadata: "media:analyze-folder-path-metadata",
  cancelPathAnalysis: "media:cancel-path-analysis",
  pathAnalysisProgress: "media:path-analysis-progress",
  getGeocoderCacheStatus: "media:get-geocoder-cache-status",
  getSpeechModelCacheStatus: "media:get-speech-model-cache-status",
  deleteSpeechModelLocalCopy: "media:delete-speech-model-local-copy",
  getTextEmbeddingModelCacheStatus: "media:get-text-embedding-model-cache-status",
  deleteTextEmbeddingModelLocalCopy: "media:delete-text-embedding-model-local-copy",
  getGpsGeocodePendingCount: "media:get-gps-geocode-pending-count",
  initGeocoder: "media:init-geocoder",
  geocoderInitProgress: "media:geocoder-init-progress",
  /** Push: auto-update state for optional renderer UI (discriminated by `type`). */
  appUpdateUiEvent: "app:update-ui-event",
  checkForUpdates: "app:check-for-updates",
  quitAndInstallUpdate: "app:quit-and-install-update",
  getAppVersion: "app:get-version",
  /** Result payload for a completed `folder-duplicate-scan` job (read once). */
  getFolderDuplicateScanResult: "media:get-folder-duplicate-scan-result",
  /** Direct children of each parent folder path (catalog `dirname(source_path)` match). */
  countMediaItemsByParentFolders: "media:count-media-items-by-parent-folders",
  /** Catalog rows under folderPath matching duplicate-scan scope rules. */
  countMediaItemsInFolderScope: "media:count-media-items-in-folder-scope",
} as const;

/** Push payload from main → renderer for optional update UI (toast, restart prompt). */
export type AppUpdateUiEvent =
  | { type: "available"; version: string }
  | { type: "downloaded"; version: string }
  | { type: "error"; message: string };

export type CheckForUpdatesResult =
  | { ok: true; message?: string }
  | { ok: false; error: string };

export interface AiInferenceGpuOption {
  id: string;
  label: string;
  dmlDeviceId: number | null;
  source: "auto" | "detected";
}

export interface AppSettings {
  libraryRoots: string[];
  sidebarCollapsed: boolean;
  hideAdvancedSettings: boolean;
  wrongImageRotationDetection: WrongImageRotationDetectionSettings;
  faceDetection: FaceDetectionSettings;
  photoAnalysis: PhotoAnalysisSettings;
  speechAnalysis: SpeechAnalysisSettings;
  folderScanning: FolderScanningSettings;
  smartAlbums: SmartAlbumSettings;
  aiImageSearch: AiImageSearchSettings;
  mediaViewer: MediaViewerSettings;
  /** Local LAN broadcast of selected folder to Smart TV browsers. */
  tvBroadcast: TvBroadcastSettings;
  pathExtraction: PathExtractionSettings;
  aiInferencePreferredGpuId: string | null;
  /**
   * Per-group concurrency limits used by the pipeline scheduler. Defaults
   * preserve today's behaviour (heavy AI pipelines stay strictly serial).
   * Advanced users may relax these to allow more parallelism.
   */
  pipelineConcurrency: PipelineConcurrencyConfig;
  /** Per-topic help wizard dismissal, future product intro, milestones (see roadmap). */
  guidedExperience: GuidedExperienceSettings;
  clientId: string;
}

export interface MediaViewerSettings {
  /** Start playback automatically when a video is selected in viewer (open, strip click, prev/next). */
  autoPlayVideoOnOpen: boolean;
  /** In slideshow mode, skip video slides instead of playing them to completion. */
  skipVideosInSlideshow: boolean;
  /** Date display format used across desktop UI date labels. */
  dateFormat: DateDisplayFormat;
}

/** Settings for broadcasting a selected folder to Smart TV browsers over LAN HTTP. */
export interface TvBroadcastSettings {
  /** When true, show the TV toolbar action and allow starting a broadcast. */
  enabled: boolean;
  /** TCP port for the local broadcast HTTP server (1024–65535). */
  port: number;
  /** When true, the TV page requires the 4-digit PIN shown on the desktop before media is accessible. */
  requirePin: boolean;
}

export const TV_BROADCAST_PORT_MIN = 1024;
export const TV_BROADCAST_PORT_MAX = 65535;
export const DEFAULT_TV_BROADCAST_PORT = 8787;

export type DateDisplayFormat = "YYYY-MM-DD" | "DD.MM.YYYY" | "MM/DD/YYYY";

export interface DatabaseLocationInfo {
  appDataPath: string;
  /** App data folder shared by all libraries. */
  userDataPath: string;
  dbFileName: string;
  /** Data folder of the active library. `null` when the active library could not be resolved. */
  databaseFolderPath: string | null;
  dbPath: string | null;
  /** Consolidated AI weights root (`ai-models`). */
  modelsPath: string;
  /** Native face/aux ONNX files (`ai-models/onnx`). */
  onnxModelsPath: string;
  /** Transformers.js Hugging Face cache root (`ai-models/huggingface`). */
  huggingfaceModelsPath: string;
  geonamesPath: string;
  cachePath: string;
  /** Temporary troubleshooting signal for packaged legacy DB compatibility checks. */
  mediaEmbeddingsCompatStatus?: string;
  semanticDebugLogPath?: string | null;
}

/** Values derived from main-process env at IPC time (no secrets). */
export interface DesktopRuntimeFlags {
  /** When true, show E2E-only “Run pipelines” controls (`EMK_E2E_RUN_PIPELINES_UI=1`). */
  showRunPipelinesTestUi: boolean;
  /** When true, do not auto-open the first-run welcome wizard (`EMK_E2E_SKIP_PRODUCT_INTRO=1`). */
  skipAutoProductIntro: boolean;
}

/** One duplicate occurrence elsewhere in the library (same content hash). */
export interface FolderDuplicateScanDuplicateEntry {
  mediaItemId: string;
  sourcePath: string;
  byteSize: number | null;
  fileMtimeMs: number | null;
  photoTakenAt: string | null;
  photoTakenPrecision: string | null;
}

/** One catalog row under the selected folder that has at least one duplicate. */
export interface FolderDuplicateScanRow {
  scopedPath: string;
  mediaItemId: string;
  byteSize: number | null;
  fileMtimeMs: number | null;
  photoTakenAt: string | null;
  photoTakenPrecision: string | null;
  mediaKind: "image" | "video";
  duplicates: FolderDuplicateScanDuplicateEntry[];
  /**
   * How duplicates were matched. Omitted or `"content-hash"` = content hash (DB or on-disk).
   * `"weak-metadata"` = same file name (basename), byte size, and file modified time (no content hash).
   */
  duplicateMatchBasis?: "content-hash" | "weak-metadata";
}

/** Completed duplicate-scan payload (stored in main until consumed via IPC). */
export interface FolderDuplicateScanResultPayload {
  folderPath: string;
  recursive: boolean;
  rows: FolderDuplicateScanRow[];
  /** Scoped files that could not be assigned a content hash (large file, missing, or hash failure). */
  skippedMissingContentHashCount: number;
  skippedLargeFileCount: number;
  skippedMissingOnDiskCount: number;
}

export type GetFolderDuplicateScanResultResponse =
  | { ok: true; result: FolderDuplicateScanResultPayload }
  | { ok: false; error: string };

/** One file chosen in the duplicate-files UI for deletion. */
export interface DuplicateMarkedFilesDeleteTarget {
  mediaItemId: string;
  sourcePath: string;
}

/** Params for the `duplicate-marked-files-delete` pipeline. */
export interface DuplicateMarkedFilesDeleteParams {
  targets: DuplicateMarkedFilesDeleteTarget[];
  useTrash: boolean;
}

/** Result from `duplicate-marked-files-delete` (also sent on pipeline `job-finished.output`). */
export interface DuplicateMarkedFilesDeleteJobResult {
  deletedMediaItemIds: string[];
  failed: Array<{ mediaItemId: string; sourcePath: string; error: string }>;
}

export interface CountMediaItemsByParentFoldersRequest {
  folderPaths: string[];
  libraryId?: string;
}

export type CountMediaItemsByParentFoldersResponse =
  | { ok: true; counts: Record<string, number> }
  | { ok: false; error: string };

export interface CountMediaItemsInFolderScopeRequest {
  folderPath: string;
  recursive: boolean;
  libraryId?: string;
}

export type CountMediaItemsInFolderScopeResponse =
  | { ok: true; count: number }
  | { ok: false; error: string };

export interface PathExtractionSettings {
  extractDates: boolean;
  useLlm: boolean;
  /** First Ollama text model id to try for path-metadata LLM (must match `ollama list` names). */
  llmModelPrimary: string;
  /** Second choice if the primary id is not installed locally. */
  llmModelFallback: string;
}

/**
 * Identifier for the face-detection model variant.
 * All variants produce 5-point landmarks in RetinaFace order so rotation
 * inference works identically across them.
 */
export type FaceDetectorModelId =
  | "retinaface"
  | "yolov12n-face"
  | "yolov12s-face"
  | "yolov12m-face"
  | "yolov12l-face";

export interface FaceDetectionSettings {
  /** Active face-detection model; switching triggers an on-demand download if not yet cached. */
  detectorModel: FaceDetectorModelId;
  /**
   * When true, folder face-detection jobs also sample video files after images.
   * Default on; persist this with the rest of `faceDetection` or the pipeline never sees it.
   */
  detectFacesInVideoFiles: boolean;
  /**
   * Seconds between sampled frames when detecting faces in a video (time-based, not every N frames).
   * Typical range 0.25–5. Clamped on sanitize.
   */
  videoFaceSampleIntervalSec: number;
  minConfidenceThreshold: number;
  minFaceBoxShortSideRatio: number;
  faceBoxOverlapMergeRatio: number;
  /**
   * Minimum cosine similarity between an untagged face embedding and a person centroid
   * to write a row to `media_item_person_suggestions` (unconfirmed similar faces).
   */
  faceRecognitionSimilarityThreshold: number;
  /**
   * Minimum cosine similarity between two untagged face embeddings required to link them
   * into the same provisional group when running “Find groups” (People → Untagged faces).
   */
  faceGroupPairwiseSimilarityThreshold: number;
  /**
   * Minimum number of faces in a provisional group after “Find groups”; smaller groups are discarded.
   */
  faceGroupMinSize: number;
  /**
   * A face is classified as `main` subject when its short side is at least this fraction
   * of the largest detected face's short side. Otherwise it is `background`.
   * Example: with 0.5, a face half as tall as the biggest face is still `main`.
   */
  mainSubjectMinSizeRatioToLargest: number;
  /**
   * Absolute floor: a face must also cover at least this fraction of the full image area
   * to qualify as `main`. Protects against photos where all faces are tiny background faces.
   */
  mainSubjectMinImageAreaRatio: number;
  /**
   * Minimum IoU between a newly-detected face box and a previously-tagged face box required
   * to carry the person tag (and cached embedding) over to the newly-detected instance when
   * re-running the pipeline with "Override existing".
   */
  preserveTaggedFacesMinIoU: number;
  /**
   * When true, previously-tagged face boxes that do NOT match any newly-detected box are kept
   * in the DB (so the user does not silently lose a person tag if the new detector misses a face).
   * When false, re-running detection replaces all `source='auto'` rows (old behavior).
   */
  keepUnmatchedTaggedFaces: boolean;
  /** Model selection for the global wrong-rotation precheck classifier. */
  imageOrientationDetection: {
    model: ImageOrientationModelId;
  };
  /**
   * Per-face 5-point landmark refinement (PFLD_GhostOne). Runs after bbox detection on YOLO
   * models that emit no landmarks; produces aligned crops for ArcFace and fills
   * `detected_features` so similarity scoring works on all detectors.
   */
  faceLandmarkRefinement: {
    enabled: boolean;
    model: FaceLandmarkModelId;
  };
  /**
   * Estimates age and gender per detected face (ViT, Apache-2.0). Persisted to
   * `media_face_instances` and displayed in the Face tags panel.
   */
  faceAgeGenderDetection: {
    enabled: boolean;
    model: FaceAgeGenderModelId;
  };
  /** When true, Face tags tab in the photo viewer shows AI age/gender estimates per face. */
  showAiAgeGenderInFaceTagsPanel: boolean;
}

/** Auxiliary (non-detector) face-pipeline model categories. */
export type AuxModelKind = "orientation" | "landmarks" | "age-gender";

export type ImageOrientationModelId = "deep-image-orientation-v1";
export type FaceLandmarkModelId = "pfld-ghostone";
export type FaceAgeGenderModelId = "onnx-age-gender-v1";

export type AuxModelId =
  | ImageOrientationModelId
  | FaceLandmarkModelId
  | FaceAgeGenderModelId;

export interface AuxModelOption {
  kind: AuxModelKind;
  id: AuxModelId;
  label: string;
  approxSizeMb: number;
  description: string;
  licenseNote: string;
}

/**
 * Static catalog of auxiliary models the app may download. Entries are keyed by `{kind, id}`
 * and mirrored in `electron/native-face/model-manager.ts` for download URLs.
 */
export const AUX_MODEL_OPTIONS: readonly AuxModelOption[] = [
  {
    kind: "orientation",
    id: "deep-image-orientation-v1",
    label: "Deep Image Orientation (EfficientNetV2)",
    approxSizeMb: 80,
    description:
      "Classifies the whole image into 0°/90°/180°/270° and suggests the correction angle.",
    licenseNote: "Apache-2.0",
  },
  {
    kind: "landmarks",
    id: "pfld-ghostone",
    label: "PFLD GhostOne (98-point landmarks)",
    approxSizeMb: 3,
    description:
      "Refines 5-point face landmarks for ArcFace alignment and fills `detected_features`.",
    licenseNote: "Apache-2.0",
  },
  {
    kind: "age-gender",
    id: "onnx-age-gender-v1",
    label: "Age + Gender (ViT)",
    approxSizeMb: 90,
    description: "Estimates age and gender per detected face.",
    licenseNote: "Apache-2.0",
  },
] as const;

export interface FaceDetectorModelOption {
  id: FaceDetectorModelId;
  label: string;
  approxSizeMb: number;
  description: string;
}

export const FACE_DETECTOR_MODEL_OPTIONS: readonly FaceDetectorModelOption[] = [
  {
    id: "retinaface",
    label: "RetinaFace (MobileNetV2)",
    approxSizeMb: 7,
    description: "Old lightweight model. Research use only (see license).",
  },
  {
    id: "yolov12n-face",
    label: "YOLOv12 Nano",
    approxSizeMb: 11,
    description: "YOLOv12 Nano — newest Nano, very fast.",
  },
  {
    id: "yolov12s-face",
    label: "YOLOv12 Small",
    approxSizeMb: 38,
    description: "Recommended YOLO default — balanced accuracy/speed.",
  },
  {
    id: "yolov12m-face",
    label: "YOLOv12 Medium",
    approxSizeMb: 79,
    description: "Higher accuracy on small / distant faces.",
  },
  {
    id: "yolov12l-face",
    label: "YOLOv12 Large",
    approxSizeMb: 102,
    description: "Best accuracy, slowest inference.",
  },
] as const;

/** Sidebar folder icon tint when face + AI search are complete but image analysis is still pending. */
export type PhotoPendingFolderIconTint = "red" | "amber" | "green";

export interface PhotoAnalysisSettings {
  /** Default vision model to use for folder Image AI analysis runs. */
  model: string;
  analysisTimeoutPerImageSec: number;
  /**
   * When true, shrink images so the longest edge is at most `downscaleLongestSidePx` before base64-encoding for Ollama.
   * Reduces memory use and failures on very large files.
   */
  downscaleBeforeLlm: boolean;
  /** Longest edge in pixels when `downscaleBeforeLlm` is true (typical range 512–2048). */
  downscaleLongestSidePx: number;
  enableTwoPassRotationConsistency: boolean;
  extractInvoiceData: boolean;
  /**
   * When face detection and AI search indexing are complete for a subtree but image analysis is not,
   * the folder list uses this color instead of the default “not done” (red) or “partial” (amber) styling.
   * `green` matches the “all pipelines complete” square (success); use when you want a calm, complete look.
   */
  folderIconWhenPhotoAnalysisPending: PhotoPendingFolderIconTint;
}

export interface WrongImageRotationDetectionSettings {
  /**
   * Analyze image rotation need before running AI pipelines (semantic index,
   * face detection, AI image analysis). If already processed for a media item,
   * later pipelines skip re-running the check.
   */
  enabled: boolean;
  /**
   * Minimum classifier confidence required for an image to be treated as wrongly
   * rotated in review views and folder summary issue counts.
   */
  minConfidenceThreshold: number;
  /**
   * Fallback method: if classifier is unavailable or cannot provide a usable
   * signal, try face landmark features (when available) to infer orientation.
   */
  useFaceLandmarkFeaturesFallback: boolean;
}

/** How quick scan pairs "deleted + new" file rows as moves under a scanned tree. */
export type QuickScanMovedFileMatchMode = "name-size" | "content-hash";

export interface FolderTreeQuickScanMoveItem {
  filename: string;
  fromFolderPath: string;
  toFolderPath: string;
  previousPath: string;
  newPath: string;
}

/**
 * Result of normal + ultra folder-tree quick scans (see main-process `[debug][folder-tree-scan]`).
 *
 * **Folder-level `metadata_scanned_at` vs per-file `metadata_extracted_at`:** a directory can show
 * `metadata_scanned_at` set after a metadata folder scan even if some files under it still have
 * `metadata_extracted_at` null (e.g. new files added later, failed extraction, or not yet processed).
 * Coverage % and “missing full scan” use only folders with **direct** image/video files on disk
 * (denominator `treeFoldersWithDirectMediaOnDiskCount`); container-only dirs are excluded.
 */
export interface FolderTreeQuickScanResult {
  ultraFastScanMs: number;
  normalScanMs: number;
  /** Disk layout walk + catalog diff (same wall time as interactive “normal” quick scan when ultra is off). */
  normalTotalMs: number;
  ultraChangedFolderCount: number;
  /** Directories visited during the quick-scan disk walk (includes the root folder). */
  ultraFoldersScanned: number;
  ultraBaselineSeeded: boolean;
  /** Walked folders that have ≥1 direct image/video on disk (coverage denominator). */
  treeFoldersWithDirectMediaOnDiskCount: number;
  /** Among those, count with `folder_analysis_status.metadata_scanned_at` set (coverage numerator). */
  treeFoldersWithMetadataFolderScanCount: number;
  /** Oldest `metadata_scanned_at` among direct-media folders that have it; drives amber when fully covered. */
  oldestMetadataFolderScanAtAmongWalkedFolders: string | null;
  newFileCount: number;
  modifiedFileCount: number;
  deletedFileCount: number;
  movedFileCount: number;
  newOrModifiedFolderCount: number;
  movedMatchModeUsed: QuickScanMovedFileMatchMode;
  deletedSamplePaths: string[];
  movedItems: FolderTreeQuickScanMoveItem[];
  newSamplePaths: string[];
  modifiedSamplePaths: string[];
  /** Image and video files the quick-scan walk listed. */
  quickScanMediaFileCount: number;
  /** Those files whose folder already has `metadata_scanned_at`. */
  fullScanMediaFileCount: number;
  /** Cataloged files on disk whose content hash is still empty. Their folders are already in the stamp count. */
  filesMissingFingerprintCount: number;
  /** Stamped folders that contain at least one of those files. The card counts them as needing a full scan. */
  foldersWithMissingFingerprintCount: number;
}

/** How much extra breakdown a summary card shows. Other cards can store their own choice. */
export type SummaryCardDetailLevel = "summary" | "details";

/** How a two-column summary card combines its column statuses into the card color. */
export type SummaryCardToneMode = "balanced" | "primary" | "worst";

/** Single-folder image count threshold for automatic metadata scan after folder selection. */
export interface FolderScanningSettings {
  /**
   * When true, selecting a folder with no direct media files but with sub-folders opens the Folder AI analysis summary
   * (same as the folder right-click action). Ignored when the folder has no sub-folders.
   */
  showFolderAiSummaryWhenSelectingEmptyFolder: boolean;
  /**
   * When true, adding a new media library root folder immediately starts a recursive full-tree metadata scan
   * on that root (`scanScope: "full"`). When false, add the root only; run scans from the folder menu as needed.
   */
  runFullMetadataScanWhenLibraryRootAdded: boolean;
  /** Run automatic scan only when image count in the selected folder (non-recursive) is strictly less than this. */
  autoMetadataScanOnSelectMaxFiles: number;
  /**
   * When true, propagate rating (and future title/description) edits into embedded file metadata via ExifTool.
   * Default off so the database can diverge from files until the user opts in.
   */
  writeEmbeddedMetadataOnUserEdit: boolean;
  /**
   * When true, reverse-geocode GPS coordinates (latitude/longitude) during metadata scan
   * to populate country, state/province, and city fields.
   * Default off — first enable triggers a ~2 GB GeoNames data download.
   */
  detectLocationFromGps: boolean;
  /** Mark folder scan freshness as outdated when the oldest scan in the tree is older than this many days. */
  markFolderScanOutdatedAfterDays: number;
  /**
   * Reuse a calculated folder analysis summary for this many hours.
   * `0` recalculates every time the summary opens. Refresh and finished scans or AI jobs still recalculate.
   */
  folderAiSummaryCacheTtlHours: FolderAiSummaryCacheTtlHours;
  /** Look of the folder dashboard: the compact cards, or the classic large cards and tables. */
  folderDashboardLayout: FolderDashboardLayout;
  /** AI jobs that count for the status mark in the folder tree and the status strip. Empty: no marks. */
  folderStatusJobs: FolderStatusJobId[];
  /**
   * When pairing "deleted + new" paths as moves in the normal quick scan: match by filename + size (fast),
   * or verify with SHA-256 of the new file vs catalog `content_hash` (slower, fewer false positives).
   */
  quickScanMovedFileMatchMode: QuickScanMovedFileMatchMode;
  /**
   * Color rule for the Face detection summary card, chosen from that card's settings menu.
   * Kept with app settings. The Settings screen does not show a control for it.
   */
  faceSummaryCardToneMode: SummaryCardToneMode;
  /**
   * Extra breakdown shown on a summary card. Missing cards use Details.
   * Chosen from that card's settings menu. The Settings screen does not show a control for it.
   */
  summaryCardDetailLevelByCard: Partial<Record<SummaryDetailCardId, SummaryCardDetailLevel>>;
}

export interface AiImageSearchSettings {
  /**
   * Hide grid items when both VLM (image) and AI-description cosine scores are strictly
   * below their respective thresholds (see `hideResultsBelowDescriptionSimilarity`).
   */
  hideResultsBelowVlmSimilarity: number;
  /** Cosine similarity vs AI title+description text embedding; paired with VLM threshold for display filter. */
  hideResultsBelowDescriptionSimilarity: number;
  /** Exact Ollama model id used for search-prompt translation / query understanding. */
  searchPromptTranslationModel: string;
  /**
   * When true, Advanced search re-orders results using LLM keyword hits (after RRF).
   * When false, keyword thresholds below are ignored and re-ranking is skipped.
   */
  keywordMatchReranking: boolean;
  /**
   * Min cosine similarity for counting a keyword hit against the image **VLM** embedding (Advanced search re-rank).
   * **0** disables the VLM limb for keyword hits (description may still apply in hybrid).
   */
  keywordMatchThresholdVlm: number;
  /**
   * Min cosine similarity for counting a keyword hit against the **AI description** embedding (Advanced search re-rank).
   * **0** disables the description limb for keyword hits.
   */
  keywordMatchThresholdDescription: number;
}

export type SmartAlbumRatingOperator = "gte" | "eq";

export interface SmartAlbumSettings {
  defaultStarRating: number | null;
  defaultStarRatingOperator: SmartAlbumRatingOperator;
  defaultAiRating: number | null;
  defaultAiRatingOperator: SmartAlbumRatingOperator;
  excludedImageCategories: string[];
}

/** Known smart-album exclusion patterns (checkboxes in Settings). Order matches persisted defaults. */
export const SMART_ALBUM_EXCLUDABLE_IMAGE_CATEGORY_OPTIONS: ReadonlyArray<{ pattern: string; label: string }> = [
  { pattern: "document*", label: "Document-like images" },
  { pattern: "*screenshot*", label: "Screenshots" },
  { pattern: "invoice_or_receipt", label: "Invoices and receipts" },
  { pattern: "presentation_slide", label: "Presentation slides" },
  { pattern: "diagram", label: "Diagrams" },
];

export const DEFAULT_FACE_DETECTION_SETTINGS: FaceDetectionSettings = {
  detectorModel: "yolov12l-face",
  detectFacesInVideoFiles: true,
  videoFaceSampleIntervalSec: 1,
  minConfidenceThreshold: 0.75,
  minFaceBoxShortSideRatio: 0.03,
  faceBoxOverlapMergeRatio: 0.5,
  faceRecognitionSimilarityThreshold: 0.38,
  faceGroupPairwiseSimilarityThreshold: 0.55,
  faceGroupMinSize: 4,
  mainSubjectMinSizeRatioToLargest: 0.5,
  mainSubjectMinImageAreaRatio: 0.01,
  preserveTaggedFacesMinIoU: 0.5,
  keepUnmatchedTaggedFaces: true,
  imageOrientationDetection: {
    model: "deep-image-orientation-v1",
  },
  faceLandmarkRefinement: {
    enabled: true,
    model: "pfld-ghostone",
  },
  faceAgeGenderDetection: {
    enabled: true,
    model: "onnx-age-gender-v1",
  },
  showAiAgeGenderInFaceTagsPanel: false,
};

export const DEFAULT_PHOTO_ANALYSIS_SETTINGS: PhotoAnalysisSettings = {
  model: "qwen3.5:9b",
  analysisTimeoutPerImageSec: 120,
  downscaleBeforeLlm: true,
  downscaleLongestSidePx: 1024,
  enableTwoPassRotationConsistency: true,
  extractInvoiceData: true,
  folderIconWhenPhotoAnalysisPending: "amber",
};

export const DEFAULT_WRONG_IMAGE_ROTATION_DETECTION_SETTINGS: WrongImageRotationDetectionSettings = {
  enabled: true,
  minConfidenceThreshold: 0.9,
  useFaceLandmarkFeaturesFallback: true,
};

export interface SpeechAnalysisSettings {
  /** When true, video speech to text may run. Turning this on does not download the model. */
  enabled: boolean;
  /** When true, each new transcript is embedded for multilingual AI search. Turning this on does not download the model. */
  indexForSearch: boolean;
  /** whisper.cpp language: `auto` detects and transcribes in that language, or a code such as `en`, `fr`, `ru`. */
  language: string;
  /** Persist per-word timestamps. Off by default because long videos grow large. */
  wordTimestamps: boolean;
  /** Persist silence gaps between speech segments. */
  includeSilenceSpans: boolean;
  /** Minimum gap, in milliseconds, stored as silence. */
  silenceMinMs: number;
  /** Mark filler words from `fillerWords`. Off by default. */
  fillerDetection: boolean;
  /** Comma-separated filler words and phrases. */
  fillerWords: string;
}

export const DEFAULT_SPEECH_FILLER_WORDS = "um, uh, er, ah, hmm, like, you know, i mean";

export const DEFAULT_SPEECH_ANALYSIS_SETTINGS: SpeechAnalysisSettings = {
  enabled: false,
  indexForSearch: true,
  language: "auto",
  wordTimestamps: false,
  includeSilenceSpans: true,
  silenceMinMs: 800,
  fillerDetection: false,
  fillerWords: DEFAULT_SPEECH_FILLER_WORDS,
};

export const DEFAULT_FOLDER_SCANNING_SETTINGS: FolderScanningSettings = {
  showFolderAiSummaryWhenSelectingEmptyFolder: true,
  runFullMetadataScanWhenLibraryRootAdded: true,
  autoMetadataScanOnSelectMaxFiles: 100,
  writeEmbeddedMetadataOnUserEdit: false,
  detectLocationFromGps: false,
  markFolderScanOutdatedAfterDays: 30,
  folderAiSummaryCacheTtlHours: DEFAULT_FOLDER_AI_SUMMARY_CACHE_TTL_HOURS,
  folderDashboardLayout: DEFAULT_FOLDER_DASHBOARD_LAYOUT,
  folderStatusJobs: [...DEFAULT_FOLDER_STATUS_JOBS],
  quickScanMovedFileMatchMode: "name-size",
  faceSummaryCardToneMode: "balanced",
  summaryCardDetailLevelByCard: {},
};

export const DEFAULT_AI_IMAGE_SEARCH_SETTINGS: AiImageSearchSettings = {
  hideResultsBelowVlmSimilarity: 0.04,
  hideResultsBelowDescriptionSimilarity: 0.6,
  searchPromptTranslationModel: "qwen2.5vl:3b",
  keywordMatchReranking: false,
  keywordMatchThresholdVlm: 0.05,
  keywordMatchThresholdDescription: 0.5,
};

export const DEFAULT_SMART_ALBUM_SETTINGS: SmartAlbumSettings = {
  defaultStarRating: null,
  defaultStarRatingOperator: "gte",
  defaultAiRating: null,
  defaultAiRatingOperator: "gte",
  excludedImageCategories: [...DEFAULT_SMART_ALBUM_EXCLUDED_IMAGE_CATEGORIES],
};

export const DEFAULT_PATH_EXTRACTION_SETTINGS: PathExtractionSettings = {
  extractDates: true,
  useLlm: false,
  llmModelPrimary: "qwen2.5vl:3b",
  llmModelFallback: "qwen3.5:9b",
};

export const DEFAULT_MEDIA_VIEWER_SETTINGS: MediaViewerSettings = {
  autoPlayVideoOnOpen: true,
  skipVideosInSlideshow: false,
  dateFormat: "DD.MM.YYYY",
};

export const DEFAULT_TV_BROADCAST_SETTINGS: TvBroadcastSettings = {
  enabled: true,
  port: DEFAULT_TV_BROADCAST_PORT,
  requirePin: true,
};

export const DEFAULT_APP_SETTINGS: Omit<AppSettings, "clientId"> = {
  libraryRoots: [],
  sidebarCollapsed: false,
  hideAdvancedSettings: true,
  wrongImageRotationDetection: DEFAULT_WRONG_IMAGE_ROTATION_DETECTION_SETTINGS,
  faceDetection: DEFAULT_FACE_DETECTION_SETTINGS,
  photoAnalysis: DEFAULT_PHOTO_ANALYSIS_SETTINGS,
  speechAnalysis: DEFAULT_SPEECH_ANALYSIS_SETTINGS,
  folderScanning: DEFAULT_FOLDER_SCANNING_SETTINGS,
  smartAlbums: DEFAULT_SMART_ALBUM_SETTINGS,
  aiImageSearch: DEFAULT_AI_IMAGE_SEARCH_SETTINGS,
  mediaViewer: DEFAULT_MEDIA_VIEWER_SETTINGS,
  tvBroadcast: DEFAULT_TV_BROADCAST_SETTINGS,
  pathExtraction: DEFAULT_PATH_EXTRACTION_SETTINGS,
  aiInferencePreferredGpuId: null,
  pipelineConcurrency: DEFAULT_PIPELINE_CONCURRENCY,
  guidedExperience: DEFAULT_GUIDED_EXPERIENCE_SETTINGS,
};

export interface FolderNode {
  path: string;
  name: string;
  hasSubdirectories: boolean;
}

export interface MediaImageItem {
  path: string;
  name: string;
  url: string;
}

export interface MediaLibraryItem {
  path: string;
  name: string;
  url: string;
  mediaKind: MediaKind;
}

export type FolderImagesProgressEvent =
  | {
      type: "started";
      requestId: string;
      folderPath: string;
      total: number | null;
      loaded: number;
    }
  | {
      type: "batch";
      requestId: string;
      folderPath: string;
      total: number | null;
      loaded: number;
      items: MediaImageItem[];
    }
  | {
      type: "completed";
      requestId: string;
      folderPath: string;
      total: number | null;
      loaded: number;
    }
  | {
      type: "failed";
      requestId: string;
      folderPath: string;
      error: string;
    };

export type FolderImagesProgressListener = (event: FolderImagesProgressEvent) => void;

export type FolderMediaProgressEvent =
  | {
      type: "started";
      requestId: string;
      folderPath: string;
      total: number | null;
      loaded: number;
    }
  | {
      type: "batch";
      requestId: string;
      folderPath: string;
      total: number | null;
      loaded: number;
      items: MediaLibraryItem[];
    }
  | {
      type: "completed";
      requestId: string;
      folderPath: string;
      total: number | null;
      loaded: number;
    }
  | {
      type: "failed";
      requestId: string;
      folderPath: string;
      error: string;
    };

export type FolderMediaProgressListener = (event: FolderMediaProgressEvent) => void;

export interface FolderStreamRequest {
  folderPath: string;
  suppressAutoMetadataScan?: boolean;
}

export type DesktopPhotoTakenPrecision = "year" | "month" | "day" | "instant";

export interface DesktopMediaItemMetadata {
  id: string;
  sourcePath: string;
  filename: string;
  mimeType: string | null;
  /** Catalog kind; falls back to inference from path/MIME when the column is unset. */
  mediaKind: MediaKind;
  /** Container duration in seconds when known (video). */
  videoDurationSec: number | null;
  width: number | null;
  height: number | null;
  byteSize: number | null;
  fileMtimeMs: number | null;
  orientation: number | null;
  fileCreatedAt: string | null;
  photoTakenAt: string | null;
  photoTakenPrecision: DesktopPhotoTakenPrecision | null;
  /** Resolved event window from path/EXIF/catalog (ISO date strings). */
  eventDateStart: string | null;
  eventDateEnd: string | null;
  embeddedTitle: string | null;
  embeddedDescription: string | null;
  embeddedLocation: string | null;
  /** XMP / Windows EXIF: -1 rejected, 0 unrated, 1–5 stars (see `docs/UX/media-library/FILE-STAR-RATING.md`). */
  starRating: number | null;
  latitude: number | null;
  longitude: number | null;
  /** Denormalized location fields for search and quick filters. */
  country: string | null;
  city: string | null;
  locationArea: string | null;
  /** GeoNames admin2 (e.g. county) when from GPS; null otherwise. */
  locationArea2: string | null;
  locationPlace: string | null;
  locationName: string | null;
  /** Catalog location provenance (`gps`, `path_llm`, `path_script`, `ai_vision`, ...). */
  locationSource: string | null;
  displayTitle: string | null;
  checksumSha256: string | null;
  contentHash: string | null;
  duplicateGroupId: string | null;
  metadataExtractedAt: string | null;
  metadataVersion: string | null;
  metadataError: string | null;
  cameraMake: string | null;
  cameraModel: string | null;
  lensModel: string | null;
  focalLengthMm: number | null;
  fNumber: number | null;
  exposureTime: string | null;
  iso: number | null;
  faceConfidences: Array<number | null>;
  sourceCount: number;
  updatedAt: string;
  aiMetadata: unknown | null;
}

export interface SetMediaItemStarRatingRequest {
  sourcePath: string;
  /** Integer 0–5 (0 = unrated / clear). */
  starRating: number;
}

export interface SetMediaItemStarRatingResult {
  success: boolean;
  error?: string;
  /** Populated when ExifTool / refresh failed after DB update. */
  fileWriteError?: string;
  metadata?: DesktopMediaItemMetadata;
  /**
   * Diagnostic surface for E2E and debugging: tells callers whether the embedded write
   * was attempted, skipped (and why), or failed. The catalog write outcome is reflected
   * in {@link success} and {@link error}.
   */
  embeddedWrite?: {
    attempted: boolean;
    /** "off" if the user disabled embedded writes; "no-source" / "validation" / "internal" otherwise. */
    skippedReason?: "off" | "no-source" | "validation" | "internal";
    awaited: boolean;
    /** Diagnostic write log; populated only under EMK_E2E_RUN_PIPELINES_UI when the write was skipped. */
    e2eWriteLog?: string;
  };
}

export type FolderAnalysisState = "not_scanned" | "in_progress" | "analyzed";

export interface FolderAnalysisStatus {
  state: FolderAnalysisState;
  photoAnalyzedAt: string | null;
  faceAnalyzedAt: string | null;
  semanticIndexedAt: string | null;
  metadataScannedAt: string | null;
  lastUpdatedAt: string | null;
}

export type FolderAiPipelineLabel = "empty" | "done" | "not_done" | "partial";

/** Subtree rollup for sidebar folder health (from DB aggregates, recursive). */
export type FolderAiSidebarRollup =
  | "empty"
  | "all_done"
  | "partial"
  | "not_done"
  /** Face + search index complete; image analysis still pending (icon color from settings). */
  | "photo_analysis_waiting"
  /** Every file of all three jobs was tried and none succeeded. */
  | "failed";

export interface FolderAiPipelineCounts {
  doneCount: number;
  failedCount: number;
  totalImages: number;
  label: FolderAiPipelineLabel;
  issueCount?: number;
  imagesWithFacesCount?: number;
  imagesWithTaggedFacesCount?: number;
  /** Images with at least one untagged face that has a stored similarity proposal. */
  imagesWithSuggestedFacesCount?: number;
  /** Videos transcribed successfully with no speech text. */
  videosWithoutVoiceCount?: number;
  /** Transcribed videos that have speech and no search embedding yet. Videos with no voice are not included. */
  speechMissingSearchCount?: number;
  /** Distinct whisper language codes on successful transcriptions. */
  languageCount?: number;
  /** Languages ordered by video count, then code. The UI shows the first three. */
  topLanguages?: SpeechDetectedLanguageCount[];
}

/** One whisper language code and how many successful videos used it. */
export interface SpeechDetectedLanguageCount {
  code: string;
  count: number;
}

/** Face detection split by media kind. `videos` is empty when video face detection is off. */
export interface FolderFaceKindCoverage {
  images: FolderAiPipelineCounts;
  videos: FolderAiPipelineCounts;
  /** False when Detect faces in video files is off. Those videos must not count as waiting. */
  videosInScope: boolean;
}

export interface FolderGeoMediaCoverage {
  total: number;
  withGpsCount: number;
  withoutGpsCount: number;
  locationDetailsDoneCount: number;
}

export interface FolderGeoLocationDetailsCoverage {
  doneCount: number;
  totalWithGps: number;
  label: FolderAiPipelineLabel;
}

export interface FolderGeoPathLlmCoverage {
  doneCount: number;
  totalImages: number;
  /** Images with non-null path_llm `country` or `country_code` in `ai_metadata.locations_by_source`. */
  filesWithCountry: number;
  /** Images with non-null path_llm area in `ai_metadata.locations_by_source`. */
  filesWithArea: number;
  /** Images with non-null path_llm city in `ai_metadata.locations_by_source`. */
  filesWithCity: number;
  label: FolderAiPipelineLabel;
}

export interface FolderGeoCoverageReport {
  images: FolderGeoMediaCoverage;
  videos: FolderGeoMediaCoverage;
  locationDetails: FolderGeoLocationDetailsCoverage;
  pathLlmLocationDetails?: FolderGeoPathLlmCoverage;
}

export type FolderSummaryCardId = "photo" | "face" | "semantic" | "rotation" | "speech" | "geo";

/** Cards that can remember Summary vs Details. `folderScan` is not a coverage section. */
export type SummaryDetailCardId = FolderSummaryCardId | "folderScan";

export interface FolderAiCoverageReport {
  folderPath: string;
  recursive: boolean;
  totalImages: number;
  photo: FolderAiPipelineCounts;
  face: FolderAiPipelineCounts;
  /**
   * Image and video face totals. Absent on older payloads; the UI then treats
   * `face` as the image pipeline and videos as out of scope.
   */
  faceKinds?: FolderFaceKindCoverage;
  semantic: FolderAiPipelineCounts;
  rotation: FolderAiPipelineCounts;
  /** Video speech-to-text. `totalImages` is the video count. */
  speech: FolderAiPipelineCounts;
  geo: FolderGeoCoverageReport;
}

export interface FolderAiSummaryReport {
  selectedWithSubfolders: FolderAiCoverageReport;
  selectedDirectOnly: FolderAiCoverageReport;
  subfolders: Array<{
    folderPath: string;
    name: string;
    coverage: FolderAiCoverageReport;
  }>;
}

export interface FolderFaceTopPersonTag {
  tagId: string;
  label: string;
  taggedFaceCount: number;
  similarFaceCount: number;
}

export interface FolderFaceCountHistogram {
  oneFace: number;
  twoFaces: number;
  threeFaces: number;
  fourFaces: number;
  fiveOrMoreFaces: number;
}

export interface FolderFaceMainSubjectHistogram {
  oneMainSubject: number;
  twoMainSubjects: number;
  threeMainSubjects: number;
  fourMainSubjects: number;
  fiveOrMoreMainSubjects: number;
}

export interface FolderFaceSummary {
  folderPath: string;
  recursive: boolean;
  totalImages: number;
  faceAnalyzedImages: number;
  faceFailedImages: number;
  imagesWithFaces: number;
  detectedFaces: number;
  confirmedTaggedFaces: number;
  suggestedUntaggedFaces: number;
  taggedFaces: number;
  untaggedFaces: number;
  imagesWithDirectPersonTag: number;
  facesWithAgeGender: number;
  facesMissingAgeGender: number;
  childFaces: number;
  adultFaces: number;
  oneMainSubjectWithBackgroundFaces: number;
  /** Present when Settings include videos in face detection. */
  totalVideos?: number;
  faceAnalyzedVideos?: number;
  videosWithFaces?: number;
  faceCountHistogram: FolderFaceCountHistogram;
  mainSubjectHistogram: FolderFaceMainSubjectHistogram;
  topPersonTags: FolderFaceTopPersonTag[];
}

export interface FolderFaceSummaryReport {
  selectedWithSubfolders: FolderFaceSummary;
  selectedDirectOnly: FolderFaceSummary;
  subfolders: Array<{
    folderPath: string;
    name: string;
    summary: FolderFaceSummary;
  }>;
}

export interface FolderFaceSummaryStreamRowSpec {
  rowId: string;
  folderPath: string;
  name: string;
  recursive: boolean;
}

export interface FolderFaceSummaryStreamStart {
  folderPath: string;
  jobId: string;
  rows: FolderFaceSummaryStreamRowSpec[];
}

/** Which face-summary rows to query. `selected` skips subfolder totals until the section is opened. */
export type FolderFaceSummaryStreamScope = "selected" | "subfolders" | "all";

export type FolderFaceSummaryStreamEvent =
  | { kind: "coverage"; jobId: string; rowId: string; coverage: FolderAiCoverageReport }
  | { kind: "summary"; jobId: string; rowId: string; summary: FolderFaceSummary }
  /** Both payloads at once. The face tab now sends coverage and summary separately. */
  | {
      kind: "row";
      jobId: string;
      rowId: string;
      summary: FolderFaceSummary;
      coverage: FolderAiCoverageReport;
    }
  | { kind: "done"; jobId: string }
  | { kind: "error"; jobId: string; message: string };

export type FolderAiSummaryStreamEvent =
  | { kind: "row"; jobId: string; rowId: string; coverage: FolderAiCoverageReport }
  | { kind: "done"; jobId: string }
  | { kind: "error"; jobId: string; message: string };

/** Speech tab reuses the face table's row ids and scopes. */
export type FolderSpeechSummaryStreamRowSpec = FolderFaceSummaryStreamRowSpec;
export type FolderSpeechSummaryStreamScope = FolderFaceSummaryStreamScope;
export type FolderSpeechSummaryStreamStart = FolderFaceSummaryStreamStart;

export type FolderSpeechSummaryStreamEvent =
  | { kind: "row"; jobId: string; rowId: string; speech: FolderAiPipelineCounts }
  | { kind: "done"; jobId: string }
  | { kind: "error"; jobId: string; message: string };

/** Row ids for `startFolderFaceSummaryStream` / face summary table (main + renderer). */
export const FOLDER_FACE_SUMMARY_STREAM_ROW_IDS = {
  selectedRecursive: "selectedRecursive",
  selectedDirect: "selectedDirect",
  singleFolder: "singleFolder",
} as const;

export const FOLDER_FACE_SUMMARY_SUBFOLDER_ROW_PREFIX = "subfolder:";

export const FOLDER_SPEECH_SUMMARY_STREAM_ROW_IDS = FOLDER_FACE_SUMMARY_STREAM_ROW_IDS;
export const FOLDER_SPEECH_SUMMARY_SUBFOLDER_ROW_PREFIX = FOLDER_FACE_SUMMARY_SUBFOLDER_ROW_PREFIX;

export function folderFaceSummarySubfolderRowId(folderPath: string): string {
  return `${FOLDER_FACE_SUMMARY_SUBFOLDER_ROW_PREFIX}${folderPath}`;
}

export interface FolderScanFreshness {
  lastMetadataScanCompletedAt: string | null;
  /** Oldest folder-level metadata scan under the tree; refined when `getFolderTreeScanSummary` completes (walked-tree MIN). */
  oldestFolderScanCompletedAt: string | null;
  oldestMetadataExtractedAt: string | null;
  lastMetadataExtractedAt: string | null;
  scannedCount: number;
  unscannedCount: number;
  totalMedia: number;
  /** Populated when `getFolderTreeScanSummary` runs quick scans; drives Folder tree scan card CTA. */
  folderTreeQuickScan: FolderTreeQuickScanResult | null;
}

export interface FolderAiSummaryOverview {
  folderPath: string;
  recursive: boolean;
  totalImages: number;
  totalVideos: number;
  scanFreshness: FolderScanFreshness;
}

export interface FolderAiSummaryOverviewReport {
  selectedWithSubfolders: FolderAiSummaryOverview;
  selectedDirectOnly: FolderAiSummaryOverview;
  hasDirectSubfolders: boolean;
  subfolders: Array<{
    folderPath: string;
    name: string;
    overview: FolderAiSummaryOverview;
  }>;
}

export interface FolderAiSummaryOverviewRequestOptions {
  includeSubfolders?: boolean;
  includeSubfolderOverviews?: boolean;
  /** Recalculate even when a snapshot for this folder is still inside the reuse period. */
  bypassCache?: boolean;
}

export interface FolderAiSummaryCacheSnapshot {
  folderPath: string;
  computedAtMs: number;
  fingerprint: string;
  overview: FolderAiSummaryOverviewReport;
  treeScan: FolderTreeScanSummary;
  coverageRecursive: FolderAiCoverageReport;
  coverageDirect: FolderAiCoverageReport;
}

export interface FolderAiSummaryCacheSaveRequest {
  folderPath: string;
  overview: FolderAiSummaryOverviewReport;
  treeScan: FolderTreeScanSummary;
  coverageRecursive: FolderAiCoverageReport;
  coverageDirect: FolderAiCoverageReport;
}

export interface FolderAiSummaryCacheSaveResult {
  computedAtMs: number;
  fingerprint: string;
}

/** Per-row stats for Quick folder scan breakdown under Subfolders. */
export interface FolderTreeQuickScanSubfolderStats {
  newFileCount: number;
  modifiedFileCount: number;
  deletedFileCount: number;
  movedFileCount: number;
  foldersWithDirectMediaOnDisk: number;
  foldersWithFolderScanRecord: number;
}

export interface FolderTreeQuickScanSubfolderRow extends FolderTreeQuickScanSubfolderStats {
  folderPath: string;
  name: string;
}

export interface FolderTreeQuickScanBreakdown {
  selectedTree: FolderTreeQuickScanSubfolderStats;
  selectedDirectOnly: FolderTreeQuickScanSubfolderStats;
  subfolders: FolderTreeQuickScanSubfolderRow[];
}

export interface FolderTreeScanSummary {
  hasDirectSubfolders: boolean;
  quickScan: FolderTreeQuickScanResult | null;
  /** Present when the folder tree has direct subfolders and quick scan succeeded. */
  quickScanBreakdown?: FolderTreeQuickScanBreakdown | null;
}

export type ImageRotationProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      folderPath: string;
      total: number;
    }
  | {
      type: "progress";
      jobId: string;
      folderPath: string;
      processed: number;
      total: number;
      wronglyRotated: number;
      skipped: number;
      failed: number;
    }
  | {
      type: "job-completed";
      jobId: string;
      folderPath: string;
      processed: number;
      total: number;
      wronglyRotated: number;
      skipped: number;
      failed: number;
    }
  | {
      type: "job-cancelled";
      jobId: string;
      folderPath: string;
      processed: number;
      total: number;
      wronglyRotated: number;
      skipped: number;
      failed: number;
    }
  | {
      type: "job-failed";
      jobId: string;
      folderPath: string;
      error: string;
    };

export type ImageRotationProgressListener = (event: ImageRotationProgressEvent) => void;

export type FolderAiPipelineKind = "photo" | "face" | "semantic" | "speech";

export interface FolderAiFailedFileItem {
  path: string;
  name: string;
  mediaKind: MediaKind;
  failedAt: string | null;
  error: string | null;
}

export interface FolderAiWronglyRotatedImagesPageRequest {
  folderPath: string;
  recursive: boolean;
  page: number;
  pageSize: number;
}

export interface FolderAiWronglyRotatedImageItem {
  id: string;
  sourcePath: string;
  name: string;
  imageUrl: string;
  folderPathRelative: string | null;
  rotationAngleClockwise: 90 | 180 | 270;
  cropRel: RelativeCropBox | null;
  confidence: number | null;
  orientationDetectionProcessedAt: string | null;
}

export interface FolderAiWronglyRotatedImagesPageResult {
  items: FolderAiWronglyRotatedImageItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApplyWrongRotationToMediaItemRequest {
  mediaItemId: string;
  angleClockwise: 90 | 180 | 270;
}

export interface DismissWrongRotationSuggestionRequest {
  mediaItemId: string;
}

export type RotationReviewMutationResult =
  | { success: true }
  | { success: false; error: string };

export interface PhotoAnalysisModelInfo {
  model: string;
  promptVersion: string;
  timestamp: string;
}

export interface PhotoAnalysisPerson {
  person_category?: "adult" | "child" | "baby" | null;
  gender?: "male" | "female" | "unknown" | "other" | null;
  average_age?: number | null;
}

export interface DocumentData {
  invoice_issuer?: string | null;
  invoice_number?: string | null;
  invoice_date?: string | null;
  client_number?: string | null;
  invoice_total_amount?: number | null;
  invoice_total_amount_currency?: string | null;
  vat_percent?: number | null;
  vat_amount?: number | null;
}

/** List / filter invoices & receipts (`image_category` = invoice_or_receipt) from catalog AI metadata. */
export interface InvoiceReceiptDocumentsListRequest {
  libraryId?: string;
  page?: number;
  pageSize?: number;
  issuedBy?: string;
  dateFrom?: string;
  dateTo?: string;
  totalFrom?: number | null;
  totalTo?: number | null;
  currency?: string;
}

export interface InvoiceReceiptDocumentRow {
  id: string;
  sourcePath: string;
  filename: string;
  mediaKind: MediaKind;
  issuer: string | null;
  invoiceDate: string | null;
  totalAmount: number | null;
  currency: string | null;
  vatPercent: number | null;
  vatAmount: number | null;
}

export interface InvoiceReceiptDocumentsListResult {
  total: number;
  rows: InvoiceReceiptDocumentRow[];
}

export type PhotoEditType =
  | "rotate"
  | "crop"
  | "straighten"
  | "exposure_fix"
  | "contrast_fix"
  | "white_balance_fix"
  | "denoise"
  | "sharpen";

export interface RelativeCropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PhotoEditSuggestion {
  edit_type: PhotoEditType;
  priority?: "high" | "medium" | "low" | null;
  reason?: string | null;
  confidence?: number | null;
  auto_apply_safe?: boolean | null;
  rotation?: {
    observed_orientation?:
      | "upright"
      | "rotated_90_cw"
      | "rotated_180"
      | "rotated_270_cw"
      | "uncertain"
      | null;
    confidence_orientation?: number | null;
    angle_degrees_clockwise?: 90 | 180 | 270 | null;
  } | null;
  crop_rel?: RelativeCropBox | null;
  crop_target?: "document" | "subject" | "horizon_fix" | "other" | null;
  straighten?: {
    angle_degrees?: number | null;
  } | null;
  exposure_fix?: {
    ev_delta?: number | null;
  } | null;
  white_balance_fix?: {
    temperature_delta?: number | null;
    tint_delta?: number | null;
  } | null;
  contrast_fix?: {
    contrast_delta?: number | null;
  } | null;
  denoise?: {
    strength_0_1?: number | null;
  } | null;
  sharpen?: {
    strength_0_1?: number | null;
  } | null;
}

export interface PhotoAnalysisOutput {
  image_category: string;
  title: string;
  description: string;
  number_of_people?: number | null;
  has_children?: boolean | null;
  has_child_or_children?: boolean | null;
  people?: PhotoAnalysisPerson[];
  location?: string | null;
  date?: string | null;
  time?: string | null;
  weather?: string | null;
  daytime?: string | null;
  photo_estetic_quality?: number | null;
  is_low_quality?: boolean | null;
  quality_issues?: string[] | null;
  edit_suggestions?: PhotoEditSuggestion[] | null;
  document_data?: DocumentData | null;
  [key: string]: unknown;
  modelInfo: PhotoAnalysisModelInfo;
}

export type PhotoAnalysisItemStatus =
  | "pending"
  | "running"
  | "success"
  | "failed"
  | "cancelled";

export interface PhotoAnalysisItemState {
  path: string;
  name: string;
  status: PhotoAnalysisItemStatus;
  elapsedSeconds?: number;
  result?: PhotoAnalysisOutput;
  error?: string;
}

export interface AnalyzeFolderPhotosRequest {
  folderPath: string;
  model?: string;
  think?: boolean;
  timeoutMsPerImage?: number;
  /** When set, overrides saved settings for this run. */
  downscaleBeforeLlm?: boolean;
  /** When set, overrides saved settings for this run (longest edge, pixels). */
  downscaleLongestSidePx?: number;
  enableTwoPassRotationConsistency?: boolean;
  useFaceFeaturesForRotation?: boolean;
  extractInvoiceData?: boolean;
  mode?: "missing" | "all";
  /** Internal option: when true, exclude files that previously failed this pipeline. */
  skipPreviouslyFailed?: boolean;
  recursive?: boolean;
  concurrency?: number;
}

export interface AnalyzeFolderPhotosResult {
  jobId: string;
  total: number;
}

export type PhotoAnalysisProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      folderPath: string;
      total: number;
      items: PhotoAnalysisItemState[];
    }
  | {
      type: "phase-updated";
      jobId: string;
      phase: "initializing-model" | "analyzing";
    }
  | {
      type: "item-updated";
      jobId: string;
      item: PhotoAnalysisItemState;
      currentFolderPath?: string;
    }
  | {
      type: "job-completed";
      jobId: string;
      folderPath: string;
      completed: number;
      failed: number;
      cancelled: number;
      averageSecondsPerFile: number;
    };

export type PhotoAnalysisProgressListener = (
  event: PhotoAnalysisProgressEvent,
) => void;

export type FaceSubjectRole = "main" | "background";

export interface FaceDetectionBox {
  bbox_xyxy: [number, number, number, number];
  score: number;
  landmarks_5: Array<[number, number]>;
  /** `shortSide(box) / max(shortSide(all boxes))`. Null when there are no other faces. */
  bboxShortSideRatioToLargest?: number | null;
  /** `box_area / image_area`, in [0,1]. */
  bboxAreaImageRatio?: number | null;
  /** Classification used by filters (e.g. "2 main subjects"). */
  subjectRole?: FaceSubjectRole;
  /**
   * Optional age/gender estimate from an auxiliary ONNX model.
   * Populated when the `faceAgeGenderDetection` toggle is enabled and the
   * model is available on disk.
   */
  ageGender?: FaceAgeGenderPrediction | null;
}

export interface FaceAgeGenderPrediction {
  /** Estimated age in years (0-100). */
  ageYears: number;
  /** "male" or "female" (case as stored). */
  gender: "male" | "female";
  /** Confidence in [0, 1] for the gender class. */
  genderConfidence: number;
  /** Identifier of the ONNX model that produced the estimate. */
  model: FaceAgeGenderModelId;
}

export type { CanonicalBoundingBox, FaceBeingBoundingBox, ProviderRawBoundingBoxReference };

export interface FaceDetectionModelInfo {
  service: string;
  modelName: string;
  modelPath?: string | null;
  timestamp: string;
}

export interface FaceDetectionOutput {
  faceCount: number;
  faces: FaceDetectionBox[];
  peopleBoundingBoxes: FaceBeingBoundingBox[];
  imageSizeForBoundingBoxes: { width: number; height: number } | null;
  modelInfo: FaceDetectionModelInfo;
}

export interface FaceDetectionServiceStatus {
  healthy: boolean;
  running: boolean;
  autoStarted: boolean;
  endpoint: string;
  modelName?: string | null;
  modelPath?: string | null;
  error?: string | null;
}

export type FaceDetectionItemStatus = PhotoAnalysisItemStatus;

export interface FaceDetectionItemState {
  path: string;
  name: string;
  status: FaceDetectionItemStatus;
  elapsedSeconds?: number;
  result?: FaceDetectionOutput;
  error?: string;
}

export interface DetectFolderFacesRequest {
  folderPath: string;
  mode?: "missing" | "all";
  /** Internal option: when true, exclude files that previously failed this pipeline. */
  skipPreviouslyFailed?: boolean;
  recursive?: boolean;
  concurrency?: number;
  faceDetectionSettings?: FaceDetectionSettings;
}

export interface DetectFolderFacesResult {
  jobId: string;
  total: number;
}

export type FaceDetectionProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      folderPath: string;
      total: number;
      items: FaceDetectionItemState[];
    }
  | {
      type: "item-updated";
      jobId: string;
      item: FaceDetectionItemState;
      currentFolderPath?: string;
    }
  | {
      type: "job-completed";
      jobId: string;
      folderPath: string;
      completed: number;
      failed: number;
      cancelled: number;
      averageSecondsPerFile: number;
    };

export type FaceDetectionProgressListener = (
  event: FaceDetectionProgressEvent,
) => void;

export type MetadataScanItemStatus = "pending" | "running" | "success" | "failed" | "cancelled";
export type MetadataScanItemAction = "created" | "updated" | "unchanged" | "failed";

export interface MetadataScanItemState {
  path: string;
  name: string;
  status: MetadataScanItemStatus;
  action?: MetadataScanItemAction;
  mediaItemId?: string | null;
  error?: string;
}

export type ScanFolderMetadataScope = "full" | "incremental";

export interface ScanFolderMetadataRequest {
  folderPath: string;
  recursive?: boolean;
  /**
   * `incremental` runs metadata scan on paths flagged by a fresh folder-tree quick scan
   * (new/changed/moved files) and on every file in a folder that still lacks a full-scan stamp.
   * Reconcile stays scoped to those folders so unrelated files are not soft-deleted.
   * Omit or `full` preserves legacy behavior (enumerate entire subtree).
   */
  scanScope?: ScanFolderMetadataScope;
}

export interface ScanFolderMetadataResult {
  jobId: string;
  total: number;
}

export type MetadataScanPhase = "preparing" | "scanning" | "large-files" | "geocoding" | "hashing-large" | "finalizing";

export type MetadataScanTriggerSource = "manual" | "auto";

export interface MetadataScanPathMove {
  previousPath: string;
  newPath: string;
}

export interface MetadataScanFilePathRef {
  path: string;
  name: string;
}

export interface MetadataScanFailedFileRef extends MetadataScanFilePathRef {
  error?: string;
}

export interface MetadataScanDeletedFileRef {
  id: string;
  sourcePath: string;
}

export type MetadataScanProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      folderPath: string;
      recursive: boolean;
      triggerSource: MetadataScanTriggerSource;
      total: number;
      items: MetadataScanItemState[];
      /**
       * Fixed for the whole job, chosen before the first step.
       * 3 = preparing, scanning, finalizing. +1 when GPS place names are on. +1 when any file is over 64 MiB.
       */
      metadataUserPhaseCount: number;
      gpsGeocodingEnabled?: boolean;
      /** First step. Large-file-only runs start on `large-files` rather than preparing. */
      initialPhase?: MetadataScanPhase;
      initialPhaseTotal?: number;
      /** Present for dashboard Play. Automatic scans omit it. */
      scanScope?: ScanFolderMetadataScope;
      /** Incremental runs: folders that still lack a full-scan stamp. */
      unstampedFolderCount?: number;
    }
  | {
      type: "phase-updated";
      jobId: string;
      phase: MetadataScanPhase;
      processed: number;
      total: number;
      gpsGeocodingEnabled?: boolean;
      geoDataUpdated?: number;
      /** Incremental runs: folders in this job whose files have all been processed. */
      foldersScanned?: number;
      /** 1-based index of this phase in the job's fixed step list. */
      phaseStep?: number;
    }
  | {
      type: "item-updated";
      jobId: string;
      item: MetadataScanItemState;
      currentFolderPath?: string;
    }
  | {
      type: "job-completed";
      jobId: string;
      folderPath: string;
      recursive: boolean;
      triggerSource: MetadataScanTriggerSource;
      total: number;
      created: number;
      updated: number;
      unchanged: number;
      failed: number;
      cancelled: number;
      gpsGeocodingEnabled: boolean;
      geoDataUpdated: number;
      /** True when the user cancelled after some work; reconciliation may still have run if prepare finished. */
      scanCancelled: boolean;
      filesCreated: MetadataScanFilePathRef[];
      filesUpdated: MetadataScanFilePathRef[];
      filesFailed: MetadataScanFailedFileRef[];
      pathMoves: MetadataScanPathMove[];
      filesDeleted: MetadataScanDeletedFileRef[];
      /**
       * Files where AI should run or re-run: new catalog rows plus updates that
       * invalidated AI (not metadata-only catalog sync).
       */
      filesNeedingAiPipelineFollowUp: number;
      /** Per-folder catalog activity; `needsAiFollowUp` counts AI-invalidating / new rows only. */
      foldersTouched: Array<{
        folderPath: string;
        created: number;
        updated: number;
        needsAiFollowUp: number;
      }>;
    };

export type MetadataScanProgressListener = (event: MetadataScanProgressEvent) => void;

export type PathAnalysisProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      folderPath: string;
      total: number;
    }
  | {
      type: "progress";
      jobId: string;
      processed: number;
      total: number;
    }
  | {
      type: "job-completed";
      jobId: string;
      folderPath: string;
      total: number;
      processed: number;
      failed: number;
    }
  | {
      type: "job-cancelled";
      jobId: string;
      folderPath: string;
    };

export type PathAnalysisProgressListener = (event: PathAnalysisProgressEvent) => void;

export type GeocoderInitStatus = "idle" | "downloading" | "loading-cache" | "parsing" | "ready" | "error";

export type GeocoderInitProgressEvent = {
  status: GeocoderInitStatus;
  error?: string;
  /** Download/indexing progress percent when available. */
  progressPercent?: number;
  /** Optional user-facing progress detail (e.g. downloaded datasets). */
  progressLabel?: string;
};

export interface GeocoderCacheStatus {
  hasLocalCopy: boolean;
}

export interface SpeechModelCacheStatus {
  hasLocalCopy: boolean;
}

export interface TextEmbeddingModelCacheStatus {
  hasLocalCopy: boolean;
}

export interface DesktopPersonTag {
  id: string;
  label: string;
  /** When true, shown first in people lists and as quick chips in AI image search. */
  pinned: boolean;
  /** ISO date-only `YYYY-MM-DD`, or null when unknown. */
  birthDate: string | null;
}

export interface DesktopPersonTagDeleteUsage {
  tagId: string;
  label: string;
  faceCount: number;
  mediaItemCount: number;
}

export type FaceEmbeddingStatus = "pending" | "indexing" | "ready" | "failed";

export interface DesktopFaceInstance {
  id: string;
  media_item_id: string;
  face_index: number;
  type: "auto";
  confidence: number | null;
  tag_id: string | null;
  tag: DesktopPersonTag | null;
  bounding_box: {
    x: number | null;
    y: number | null;
    width: number | null;
    height: number | null;
  };
  /** Same space as People thumbnails: detection / bbox_ref vs media_items. */
  ref_image_width: number | null;
  ref_image_height: number | null;
  landmarks_5: Array<[number, number]> | null;
  embedding_status: FaceEmbeddingStatus | null;
  cluster_id: string | null;
  crop_path: string | null;
  estimated_age_years: number | null;
  estimated_gender: string | null;
  age_gender_confidence: number | null;
  age_gender_model: string | null;
}

export interface EmbedFolderFacesRequest {
  folderPath: string;
  mode?: "missing" | "all";
  concurrency?: number;
}

export interface EmbedFolderFacesResult {
  jobId: string;
  total: number;
}

export type FaceEmbeddingItemStatus = "pending" | "running" | "success" | "failed" | "cancelled";

export interface FaceEmbeddingItemState {
  faceInstanceId: string;
  mediaItemId: string;
  sourcePath: string;
  status: FaceEmbeddingItemStatus;
  error?: string;
}

export type FaceEmbeddingProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      folderPath: string;
      total: number;
    }
  | {
      type: "item-updated";
      jobId: string;
      faceInstanceId: string;
      status: FaceEmbeddingItemStatus;
      error?: string;
    }
  | {
      type: "job-completed";
      jobId: string;
      folderPath: string;
      embedded: number;
      failed: number;
      cancelled: number;
    };

export type FaceEmbeddingProgressListener = (event: FaceEmbeddingProgressEvent) => void;

export type FaceClusteringProgressPhase =
  | "loading"
  | "clustering"
  | "persisting"
  | "refreshing-suggestions";

export type FaceClusteringProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      totalFaces: number;
    }
  | {
      type: "progress";
      jobId: string;
      phase: FaceClusteringProgressPhase;
      processed: number;
      total: number;
    }
  | {
      type: "job-completed";
      jobId: string;
      clusterCount: number;
      suggestionsRefreshed?: number;
    }
  | {
      type: "job-failed";
      jobId: string;
      error: string;
    }
  | {
      type: "job-cancelled";
      jobId: string;
    };

export type FaceClusteringProgressListener = (event: FaceClusteringProgressEvent) => void;

export type SimilarUntaggedCountsProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      total: number;
      tagIds: string[];
    }
  | {
      type: "progress";
      jobId: string;
      processed: number;
      total: number;
      counts: Record<string, number>;
    }
  | { type: "job-completed"; jobId: string; counts: Record<string, number> }
  | { type: "job-failed"; jobId: string; error: string }
  | { type: "job-cancelled"; jobId: string };

export type SimilarUntaggedCountsProgressListener = (
  event: SimilarUntaggedCountsProgressEvent,
) => void;

// TEMPORARY: description embedding backfill — remove after migration
export type DescEmbedBackfillProgressEvent =
  | { type: "started"; jobId: string; total: number }
  | { type: "progress"; jobId: string; processed: number; total: number; indexed: number; skipped: number; failed: number }
  | { type: "completed"; jobId: string; indexed: number; skipped: number; failed: number }
  | { type: "failed"; jobId: string; error: string }
  | { type: "cancelled"; jobId: string };

export type DescEmbedBackfillProgressListener = (event: DescEmbedBackfillProgressEvent) => void;

export type SemanticIndexItemStatus = "pending" | "running" | "success" | "failed" | "cancelled";

export interface SemanticIndexItemState {
  path: string;
  name: string;
  status: SemanticIndexItemStatus;
  elapsedSeconds?: number;
  error?: string;
}

export interface IndexFolderSemanticRequest {
  folderPath: string;
  mode?: "missing" | "all";
  /** Internal option: when true, exclude files that previously failed this pipeline. */
  skipPreviouslyFailed?: boolean;
  recursive?: boolean;
}

export interface IndexFolderSemanticResult {
  jobId: string;
  total: number;
}

export type SemanticIndexProgressEvent =
  | {
      type: "job-started";
      jobId: string;
      folderPath: string;
      total: number;
      items: SemanticIndexItemState[];
    }
  | {
      type: "phase-updated";
      jobId: string;
      phase: "indexing";
    }
  | {
      type: "item-updated";
      jobId: string;
      item: SemanticIndexItemState;
      currentFolderPath?: string;
    }
  | {
      type: "job-completed";
      jobId: string;
      folderPath: string;
      completed: number;
      failed: number;
      cancelled: number;
      averageSecondsPerFile: number;
      topFailureReasons?: Array<{ reason: string; count: number }>;
    };

export type SemanticIndexProgressListener = (event: SemanticIndexProgressEvent) => void;

export type FaceModelDownloadProgressEvent =
  | {
      type: "started";
      filename: string | null;
      message: string;
      startedAtIso: string;
    }
  | {
      type: "progress";
      filename: string;
      downloadedBytes: number;
      totalBytes: number | null;
      percent: number | null;
      message: string;
    }
  | {
      type: "completed";
      durationMs: number;
      message: string;
    }
  | {
      type: "failed";
      durationMs: number;
      error: string;
      message: string;
    };

export type FaceModelDownloadProgressListener = (
  event: FaceModelDownloadProgressEvent,
) => void;

export interface SimilarFaceSearchResult {
  faceInstanceId: string;
  mediaItemId: string;
  sourcePath: string;
  tagId: string | null;
  tagLabel: string | null;
  score: number;
  bboxX: number;
  bboxY: number;
  bboxWidth: number;
  bboxHeight: number;
  imageWidth: number | null;
  imageHeight: number | null;
}

/** Best matching existing person tag for an unassigned face (embedding similarity). */
export interface DesktopFacePersonTagSuggestion {
  tagId: string;
  tagLabel: string;
  score: number;
}

export interface DesktopPersonGroup {
  id: string;
  name: string;
}

/** Per untagged cluster: embedding member count vs centroid matches (same metric as findPersonMatches). */
export interface ClusterPersonCentroidMatchStats {
  memberCount: number;
  /** Cosine similarity >= threshold (high band). */
  matchingCount: number;
  /** lowThreshold <= similarity < threshold (10 percentage points below threshold, floored at 0). */
  midBandCount: number;
  /** Similarity < lowThreshold or unusable embedding. */
  belowMidCount: number;
}

export interface DesktopPersonTagWithFaceCount {
  id: string;
  label: string;
  pinned: boolean;
  /** ISO date-only `YYYY-MM-DD`, or null when unknown. */
  birthDate: string | null;
  taggedFaceCount: number;
  similarFaceCount: number;
}

export interface FaceClusterFaceInfo {
  faceInstanceId: string;
  sourcePath: string;
  bboxX: number;
  bboxY: number;
  bboxWidth: number;
  bboxHeight: number;
  imageWidth: number | null;
  imageHeight: number | null;
}

export interface FaceClusterInfo {
  clusterId: string;
  representativeFace: FaceClusterFaceInfo | null;
  memberCount: number;
  /** Loaded lazily per cluster via `listClusterFaceIds`; omitted on summary fetch. */
  faceIds?: string[];
}

export interface FaceClustersPageResult {
  clusters: FaceClusterInfo[];
  totalCount: number;
}

export interface FaceClusteringStats {
  readyUntaggedFaceCount: number;
  ungroupedReadyUntaggedFaceCount: number;
}

export interface FaceClusterTagSuggestion {
  tagId: string;
  tagLabel: string;
  score: number;
  sampleCount: number;
}

export interface TaggedFaceInfo {
  faceInstanceId: string;
  mediaItemId: string;
  sourcePath: string;
  confidence: number | null;
  bboxX: number;
  bboxY: number;
  bboxWidth: number;
  bboxHeight: number;
  imageWidth: number | null;
  imageHeight: number | null;
}

export interface EmbeddingModelStatus {
  modelName: string | null;
  dimension: number | null;
  loaded: boolean;
}

export interface TvBroadcastStartRequest {
  folderPath: string;
  /** Port from settings; validated server-side. */
  port: number;
  /** When false, skip PIN gate on the TV client. Defaults to true. */
  requirePin?: boolean;
}

export interface TvBroadcastStartResult {
  ok: boolean;
  status: TvBroadcastStatus;
  error?: string;
}

export interface TvBroadcastStatus {
  active: boolean;
  folderPath: string | null;
  url: string | null;
  pin: string | null;
  port: number | null;
  lanIp: string | null;
  requirePin: boolean | null;
}

export interface FaceEmbeddingStats {
  totalFaces: number;
  withEmbeddings: number;
  withLandmarks: number;
  pending: number;
}

/** Image-to-image similarity (VLM embedding cosine); main adds source row first with score 1. */
export interface FindSimilarImagesRequest {
  sourcePath: string;
  /** Minimum cosine similarity in (0, 1], e.g. 0.9 for 90%. */
  minSimilarity: number;
}

export interface FindSimilarImagesResultRow {
  mediaItemId: string;
  path: string;
  name: string;
  score: number;
  city: string | null;
  country: string | null;
  peopleDetected: number | null;
  ageMin: number | null;
  ageMax: number | null;
}

export interface DesktopApi {
  selectLibraryFolder: () => Promise<string | null>;
  readFolderChildren: (folderPath: string) => Promise<FolderNode[]>;
  pruneFolderAnalysisForMissingChildren: (
    parentPath: string,
    existingChildren: string[],
  ) => Promise<{ removed: number }>;
  revealItemInFolder: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  listFolderImages: (folderPath: string) => Promise<MediaImageItem[]>;
  startFolderImagesStream: (request: string | FolderStreamRequest) => Promise<{ requestId: string }>;
  onFolderImagesProgress: (listener: FolderImagesProgressListener) => () => void;
  listFolderMedia: (folderPath: string) => Promise<MediaLibraryItem[]>;
  startFolderMediaStream: (request: string | FolderStreamRequest) => Promise<{ requestId: string }>;
  onFolderMediaProgress: (listener: FolderMediaProgressListener) => () => void;
  getSettings: () => Promise<AppSettings>;
  /** Latest database-open stage. `ready` once SQLite can be queried. */
  getDatabaseStartupStatus: () => Promise<DatabaseStartupProgressEvent>;
  onDatabaseStartupProgress: (
    listener: (event: DatabaseStartupProgressEvent) => void,
  ) => () => void;
  getDatabaseLocation: () => Promise<DatabaseLocationInfo>;
  getDesktopRuntimeFlags: () => Promise<DesktopRuntimeFlags>;
  getAiInferenceGpuOptions: () => Promise<AiInferenceGpuOption[]>;
  saveSettings: (settings: AppSettings) => Promise<void>;
  /** Fired when settings were written from any source (including IPC saveSettings) so UI state matches disk. */
  onSettingsSaved: (listener: (settings: AppSettings) => void) => () => void;
  startTvBroadcast: (request: TvBroadcastStartRequest) => Promise<TvBroadcastStartResult>;
  stopTvBroadcast: () => Promise<TvBroadcastStatus>;
  getTvBroadcastStatus: () => Promise<TvBroadcastStatus>;
  onTvBroadcastStatusChanged: (listener: (status: TvBroadcastStatus) => void) => () => void;
  getFolderAnalysisStatuses: () => Promise<Record<string, FolderAnalysisStatus>>;
  getFolderAiSummaryOverview: (
    folderPath: string,
    options?: FolderAiSummaryOverviewRequestOptions,
  ) => Promise<FolderAiSummaryOverviewReport>;
  getFolderTreeScanSummary: (
    folderPath: string,
    outdatedAfterDays?: number,
    bypassCache?: boolean,
  ) => Promise<FolderTreeScanSummary>;
  getFolderAiSummaryReport: (folderPath: string) => Promise<FolderAiSummaryReport>;
  getFolderFaceSummaryReport: (folderPath: string) => Promise<FolderFaceSummaryReport>;
  startFolderFaceSummaryStream: (
    folderPath: string,
    jobId: string,
    scope?: FolderFaceSummaryStreamScope,
  ) => Promise<FolderFaceSummaryStreamStart>;
  cancelFolderFaceSummaryStream: (jobId: string) => Promise<boolean>;
  onFolderFaceSummaryProgress: (
    listener: (payload: FolderFaceSummaryStreamEvent) => void,
  ) => () => void;
  startFolderSpeechSummaryStream: (
    folderPath: string,
    jobId: string,
    scope?: FolderSpeechSummaryStreamScope,
  ) => Promise<FolderSpeechSummaryStreamStart>;
  cancelFolderSpeechSummaryStream: (jobId: string) => Promise<boolean>;
  onFolderSpeechSummaryProgress: (
    listener: (payload: FolderSpeechSummaryStreamEvent) => void,
  ) => () => void;
  startFolderAiSummaryStream: (
    folderPath: string,
    jobId: string,
  ) => Promise<FolderFaceSummaryStreamStart>;
  cancelFolderAiSummaryStream: (jobId: string) => Promise<boolean>;
  onFolderAiSummaryStreamProgress: (
    listener: (payload: FolderAiSummaryStreamEvent) => void,
  ) => () => void;
  getFolderAiFailedFiles: (
    folderPath: string,
    pipeline: FolderAiPipelineKind,
    recursive: boolean,
  ) => Promise<FolderAiFailedFileItem[]>;
  getFolderAiWronglyRotatedImages: (
    request: FolderAiWronglyRotatedImagesPageRequest,
  ) => Promise<FolderAiWronglyRotatedImagesPageResult>;
  applyWrongRotationToMediaItem: (
    request: ApplyWrongRotationToMediaItemRequest,
  ) => Promise<RotationReviewMutationResult>;
  dismissWrongRotationSuggestion: (
    request: DismissWrongRotationSuggestionRequest,
  ) => Promise<RotationReviewMutationResult>;
  getFolderAiCoverage: (
    folderPath: string,
    recursive: boolean,
    sections?: FolderSummaryCardId[],
    bypassCache?: boolean,
  ) => Promise<FolderAiCoverageReport>;
  getFolderAiSummaryCache: (folderPath: string) => Promise<FolderAiSummaryCacheSnapshot | null>;
  saveFolderAiSummaryCache: (
    request: FolderAiSummaryCacheSaveRequest,
  ) => Promise<FolderAiSummaryCacheSaveResult | null>;
  invalidateFolderAiSummaryCache: (folderPaths: string[]) => Promise<void>;
  getFolderAiRollupsBatch: (folderPaths: string[]) => Promise<Record<string, FolderAiSidebarRollup>>;
  /** Counts of the asked jobs for each folder with its subfolders. */
  getFolderStatusProgress: (
    folderPaths: string[],
    jobs: FolderStatusJobId[],
  ) => Promise<Record<string, FolderStatusProgress>>;
  detectFolderImageRotation: (request: {
    folderPath: string;
    recursive?: boolean;
    mode?: "missing" | "all";
  }) => Promise<{ jobId: string; total: number }>;
  cancelImageRotationDetection: (jobId: string) => Promise<boolean>;
  onImageRotationProgress: (listener: ImageRotationProgressListener) => () => void;
  analyzeFolderPhotos: (
    request: AnalyzeFolderPhotosRequest,
  ) => Promise<AnalyzeFolderPhotosResult>;
  cancelPhotoAnalysis: (jobId: string) => Promise<boolean>;
  onPhotoAnalysisProgress: (
    listener: PhotoAnalysisProgressListener,
  ) => () => void;
  detectFolderFaces: (
    request: DetectFolderFacesRequest,
  ) => Promise<DetectFolderFacesResult>;
  cancelFaceDetection: (jobId: string) => Promise<boolean>;
  onFaceDetectionProgress: (
    listener: FaceDetectionProgressListener,
  ) => () => void;
  getFaceDetectionServiceStatus: () => Promise<FaceDetectionServiceStatus>;
  indexFolderSemanticEmbeddings: (request: IndexFolderSemanticRequest) => Promise<IndexFolderSemanticResult>;
  cancelSemanticEmbeddingIndex: (jobId: string) => Promise<boolean>;
  onSemanticIndexProgress: (listener: SemanticIndexProgressListener) => () => void;
  onFaceModelDownloadProgress: (
    listener: FaceModelDownloadProgressListener,
  ) => () => void;
  /**
   * Ensure the ONNX weights for the given face detector are present on disk.
   * Emits progress via `faceModelDownloadProgress`. Resolves when cached or downloaded.
   */
  ensureDetectorModel: (detectorModel: FaceDetectorModelId) => Promise<{
    success: boolean;
    alreadyPresent: boolean;
    error?: string;
  }>;
  /**
   * Ensure the ONNX weights for an auxiliary face-pipeline model (orientation classifier,
   * landmark refiner, or age/gender estimator) are present on disk.
   * Emits progress via `faceModelDownloadProgress`.
   */
  ensureAuxModel: (
    kind: AuxModelKind,
    modelId: AuxModelId,
  ) => Promise<{
    success: boolean;
    alreadyPresent: boolean;
    error?: string;
  }>;
  getSemanticEmbeddingStatus: () => Promise<{
    model: string;
    textEmbeddingReady: boolean;
    onnxTextEmbeddingReady: boolean;
    visionModelReady: boolean;
    visionOnnxReady: boolean;
    lastProbeError: string | null;
    vectorBackend: "classic" | "sqlite-vec";
    vectorBackendError: string | null;
    indexingInProgress: boolean;
    currentJobId: string | null;
    currentFolderPath: string | null;
  }>;
  getSemanticIndexDebugLogTail: () => Promise<{ path: string | null; content: string }>;
  semanticSearchPhotos: (request: {
    query: string;
    limit?: number;
    folderPath?: string;
    recursive?: boolean;
    personTagIds?: string[];
    includeUnconfirmedFaces?: boolean;
    /** ISO date string lower bound (e.g. catalog event / path extraction). */
    eventDateStart?: string;
    /** ISO date string upper bound. */
    eventDateEnd?: string;
    /** Case-insensitive substring match across country, city, area, place, location name. */
    locationQuery?: string;
    advancedSearch?: boolean;
    translateToEnglish?: boolean;
    queryAnalysisModel?: string;
    /** Grid visibility: min VLM cosine (`hideResultsBelowVlmSimilarity`). */
    vlmSimilarityThreshold?: number;
    /** Grid visibility: min AI-description cosine (`hideResultsBelowDescriptionSimilarity`). */
    descriptionSimilarityThreshold?: number;
    /** When true, run keyword-based re-ranking after RRF. See `AiImageSearchSettings.keywordMatchReranking`. */
    keywordMatchReranking?: boolean;
    /** Advanced search keyword hit floor for VLM embeddings. See `AiImageSearchSettings.keywordMatchThresholdVlm`. */
    keywordMatchThresholdVlm?: number;
    /** Advanced search keyword hit floor for AI description embeddings. */
    keywordMatchThresholdDescription?: number;
    /** Rank / fuse / gate by VLM + description (default), VLM only, or description only. */
    signalMode?: SemanticSearchSignalMode;
    /** all, photos only, or videos only. Defaults to all. */
    mediaKind?: "all" | "image" | "video";
  }) => Promise<{
    results: Array<{
      mediaItemId: string;
      path: string;
      name: string;
      url: string;
      /** RRF fusion score (VLM + AI description ranks); unchanged when keyword re-rank runs (order only). */
      score: number;
      /** Cosine similarity vs image embedding; undefined if not in vision candidate set. */
      vlmSimilarity?: number;
      /** Cosine similarity vs AI text embedding; undefined if not in description candidate set. */
      descriptionSimilarity?: number;
      /** Cosine similarity vs the best spoken chunk or summary. */
      speechSimilarity?: number;
      speechSnippet?: string;
      /** Milliseconds into the video. Null when the winning row is a summary or an exact-word hit. */
      speechStartMs?: number | null;
      speechMatch?: "semantic" | "keyword";
      city: string | null;
      country: string | null;
      peopleDetected: number | null;
      ageMin: number | null;
      ageMax: number | null;
    }>;
    queryAnalysis?: {
      originalLanguage: string;
      translated: boolean;
      englishQuery: string;
      keywords: string[];
    };
  }>;
  findSimilarImages: (
    request: FindSimilarImagesRequest,
  ) => Promise<
    | { ok: true; results: FindSimilarImagesResultRow[] }
    | { ok: false; error: string }
  >;
  scanFolderMetadata: (
    request: ScanFolderMetadataRequest,
  ) => Promise<ScanFolderMetadataResult>;
  cancelMetadataScan: (jobId: string) => Promise<boolean>;
  onMetadataScanProgress: (listener: MetadataScanProgressListener) => () => void;
  getMediaItemsByPaths: (paths: string[]) => Promise<Record<string, DesktopMediaItemMetadata>>;
  setMediaItemStarRating: (
    request: SetMediaItemStarRatingRequest,
  ) => Promise<SetMediaItemStarRatingResult>;
  listAlbums: (request?: AlbumListRequest) => Promise<AlbumListResult>;
  createAlbum: (title: string) => Promise<MediaAlbumSummary>;
  updateAlbumTitle: (albumId: string, title: string) => Promise<MediaAlbumSummary>;
  deleteAlbum: (albumId: string) => Promise<void>;
  listAlbumItems: (request: AlbumItemsRequest) => Promise<AlbumItemsResult>;
  reorderAlbumMediaItem: (params: ReorderAlbumMediaItemParams) => Promise<void>;
  listAlbumsForMediaItem: (mediaItemIdOrPath: string) => Promise<AlbumMembership[]>;
  addMediaItemsToAlbum: (albumId: string, mediaItemIds: string[]) => Promise<void>;
  removeMediaItemFromAlbum: (albumId: string, mediaItemId: string) => Promise<void>;
  setAlbumCover: (albumId: string, mediaItemId: string | null) => Promise<void>;
  listSmartAlbumPlaces: (request: SmartAlbumPlacesRequest) => Promise<SmartAlbumPlacesResult>;
  listSmartAlbumYears: (request?: SmartAlbumYearsRequest) => Promise<SmartAlbumYearsResult>;
  listSmartAlbumItems: (request: SmartAlbumItemsRequest) => Promise<AlbumItemsResult>;
  countInvoiceReceiptDocuments: (libraryId?: string) => Promise<number>;
  listInvoiceReceiptDocuments: (
    request: InvoiceReceiptDocumentsListRequest,
  ) => Promise<InvoiceReceiptDocumentsListResult>;
  onMediaItemMetadataRefreshed: (
    listener: (byPath: Record<string, DesktopMediaItemMetadata>) => void,
  ) => () => void;
  listPersonTags: () => Promise<DesktopPersonTag[]>;
  listPersonTagsWithFaceCounts: () => Promise<DesktopPersonTagWithFaceCount[]>;
  listPersonGroups: () => Promise<DesktopPersonGroup[]>;
  createPersonGroup: (name: string) => Promise<DesktopPersonGroup>;
  setPersonTagGroups: (tagId: string, groupIds: string[]) => Promise<void>;
  getPersonTagGroupsForTagIds: (
    tagIds: string[],
  ) => Promise<Record<string, DesktopPersonGroup[]>>;
  updatePersonGroupName: (groupId: string, name: string) => Promise<DesktopPersonGroup>;
  deletePersonGroup: (groupId: string) => Promise<void>;
  listPersonTagsInGroup: (groupId: string) => Promise<DesktopPersonTag[]>;
  getClusterPersonMatchStatsBatch: (
    items: Array<{ clusterId: string; tagId: string }>,
    threshold?: number,
  ) => Promise<Record<string, ClusterPersonCentroidMatchStats>>;
  getClusterMemberFaceIdsForPersonSimilarityFilter: (
    clusterId: string,
    tagId: string,
    mode: "matching" | "mid" | "below",
    threshold?: number,
  ) => Promise<string[]>;
  getSimilarUntaggedFaceCountsForTags: (
    tagIds: string[],
    threshold?: number,
  ) => Promise<Record<string, number>>;
  startSimilarUntaggedFaceCountsJob: (request: {
    tagIds: string[];
    threshold?: number;
  }) => Promise<{ jobId: string }>;
  cancelSimilarUntaggedFaceCountsJob: (jobId: string) => Promise<boolean>;
  onSimilarUntaggedCountsProgress: (
    listener: SimilarUntaggedCountsProgressListener,
  ) => () => void;
  createPersonTag: (label: string, birthDate?: string | null) => Promise<DesktopPersonTag>;
  updatePersonTagLabel: (tagId: string, label: string) => Promise<DesktopPersonTag>;
  updatePersonTagBirthDate: (tagId: string, birthDate: string | null) => Promise<DesktopPersonTag>;
  getPersonTagDeleteUsage: (tagId: string) => Promise<DesktopPersonTagDeleteUsage>;
  deletePersonTag: (tagId: string) => Promise<boolean>;
  setPersonTagPinned: (tagId: string, pinned: boolean) => Promise<DesktopPersonTag>;
  listFaceInstancesForMediaItem: (mediaItemId: string) => Promise<DesktopFaceInstance[]>;
  assignPersonTagToFace: (faceInstanceId: string, tagId: string) => Promise<DesktopFaceInstance | null>;
  assignPersonTagsToFaces: (
    faceInstanceIds: string[],
    tagId: string,
  ) => Promise<{ assignedCount: number }>;
  refreshPersonSuggestionsForTag: (tagId: string) => Promise<{ count: number }>;
  recomputePersonCentroid: (
    tagId: string,
  ) => Promise<{ success: true } | { success: false; error: string }>;
  clearPersonTagFromFace: (faceInstanceId: string) => Promise<DesktopFaceInstance | null>;
  deleteFaceInstance: (faceInstanceId: string) => Promise<boolean>;
  detectFacesForMediaItem: (
    sourcePath: string,
    faceDetectionSettings?: FaceDetectionSettings,
  ) => Promise<{ success: boolean; faceCount: number }>;
  embedFolderFaces: (
    request: EmbedFolderFacesRequest,
  ) => Promise<EmbedFolderFacesResult>;
  cancelFaceEmbedding: (jobId: string) => Promise<boolean>;
  onFaceEmbeddingProgress: (listener: FaceEmbeddingProgressListener) => () => void;
  getEmbeddingModelStatus: () => Promise<EmbeddingModelStatus>;
  getEmbeddingStats: () => Promise<FaceEmbeddingStats>;
  searchSimilarFaces: (request: {
    faceInstanceId: string;
    threshold?: number;
    limit?: number;
    /** When true, only compare against faces that already have a person tag. */
    taggedOnly?: boolean;
  }) => Promise<SimilarFaceSearchResult[]>;
  suggestPersonTagForFace: (request: {
    faceInstanceId: string;
    threshold?: number;
  }) => Promise<DesktopFacePersonTagSuggestion | null>;
  findPersonMatches: (request: {
    tagId: string;
    threshold?: number;
    limit?: number;
  }) => Promise<SimilarFaceSearchResult[]>;
  getFaceClusters: (request?: {
    offset?: number;
    limit?: number;
  }) => Promise<FaceClustersPageResult>;
  getFaceClusteringStats: () => Promise<FaceClusteringStats>;
  listClusterFaceIds: (
    clusterId: string,
    options?: { offset?: number; limit?: number },
  ) => Promise<string[]>;
  runFaceClustering: (options?: {
    similarityThreshold?: number;
    minClusterSize?: number;
  }) => Promise<{ jobId: string }>;
  cancelFaceClustering: (jobId: string) => Promise<boolean>;
  onFaceClusteringProgress: (listener: FaceClusteringProgressListener) => () => void;
  assignClusterToPerson: (
    clusterId: string,
    tagId: string,
  ) => Promise<{ assignedCount: number }>;
  suggestPersonTagForCluster: (
    clusterId: string,
    threshold?: number,
  ) => Promise<FaceClusterTagSuggestion | null>;
  suggestPersonTagsForClusters: (
    clusterIds: string[],
    threshold?: number,
  ) => Promise<Record<string, FaceClusterTagSuggestion | null>>;
  getFaceCropPaths: (
    faceInstanceIds: string[],
  ) => Promise<Record<string, string | null>>;
  getFaceInfoByIds: (
    faceInstanceIds: string[],
  ) => Promise<Record<string, FaceClusterFaceInfo | null>>;
  getFaceToPersonCentroidSimilarities: (
    faceInstanceIds: string[],
    tagId: string,
  ) => Promise<Record<string, number>>;
  refreshPersonSuggestions: () => Promise<{ count: number }>;
  listFacesForPerson: (
    tagId: string,
  ) => Promise<TaggedFaceInfo[]>;
  reprocessFaceCropsAndEmbeddings: () => Promise<{
    totalCropsNeeded: number;
    totalEmbeddingsNeeded: number;
  }>;
  purgeDeletedMediaItems: () => Promise<{
    purgedMediaItems: number;
    purgedFaceInstances: number;
    purgedEmbeddings: number;
    purgedAlbumItems: number;
    purgedItemTags: number;
    purgedFsObjects: number;
    purgedSources: number;
  }>;
  purgeSoftDeletedMediaItemsByIds: (mediaItemIds: string[]) => Promise<{
    purgedMediaItems: number;
    purgedFaceInstances: number;
    purgedEmbeddings: number;
    purgedAlbumItems: number;
    purgedItemTags: number;
    purgedFsObjects: number;
    purgedSources: number;
  }>;
  analyzeFolderPathMetadata: (request: {
    folderPath: string;
    recursive?: boolean;
    model?: string;
  }) => Promise<{ jobId: string; total: number }>;
  cancelPathAnalysis: (jobId: string) => Promise<boolean>;
  onPathAnalysisProgress: (listener: PathAnalysisProgressListener) => () => void;
  getGeocoderCacheStatus: () => Promise<GeocoderCacheStatus>;
  getSpeechModelCacheStatus: () => Promise<SpeechModelCacheStatus>;
  deleteSpeechModelLocalCopy: () => Promise<SpeechModelCacheStatus>;
  getTextEmbeddingModelCacheStatus: () => Promise<TextEmbeddingModelCacheStatus>;
  deleteTextEmbeddingModelLocalCopy: () => Promise<TextEmbeddingModelCacheStatus>;
  /** Items under folderPath that have GPS coords but still need reverse-geocoding into catalog fields. */
  getGpsGeocodePendingCount: (request: { folderPath: string; recursive?: boolean }) => Promise<number>;
  initGeocoder: (options?: { forceRefresh?: boolean }) => Promise<void>;
  onGeocoderInitProgress: (listener: (event: GeocoderInitProgressEvent) => void) => () => void;
  // TEMPORARY: description embedding backfill — remove after migration
  indexDescriptionEmbeddings: (request: {
    folderPath: string;
    recursive: boolean;
  }) => Promise<{ jobId: string }>;
  cancelDescEmbedBackfill: (jobId: string) => Promise<boolean>;
  onDescEmbedBackfillProgress: (listener: DescEmbedBackfillProgressListener) => () => void;
  /**
   * Central pipeline orchestration surface. See `pipeline-ipc.ts` for the
   * type details. Phase 1 onwards: enqueue / cancel / observe bundled and
   * standalone pipelines through a single FIFO scheduler.
   */
  pipelines: PipelineDesktopApi;
  /** Reads cached result from the last successful `folder-duplicate-scan` job for `jobId`. */
  getFolderDuplicateScanResult: (jobId: string) => Promise<GetFolderDuplicateScanResultResponse>;
  /** Counts non-deleted catalog rows whose parent directory equals each requested path (exact match after normalization). */
  countMediaItemsByParentFolders: (
    request: CountMediaItemsByParentFoldersRequest,
  ) => Promise<CountMediaItemsByParentFoldersResponse>;
  /** Counts catalog rows under folderPath using the same scope as folder duplicate scan. */
  countMediaItemsInFolderScope: (
    request: CountMediaItemsInFolderScopeRequest,
  ) => Promise<CountMediaItemsInFolderScopeResponse>;
  /** Manual update check; dev builds open the latest releases page in the browser. */
  checkForUpdates: () => Promise<CheckForUpdatesResult>;
  /** Install a downloaded update and restart (no-op if not packaged / no pending update). */
  quitAndInstallPendingUpdate: () => Promise<void>;
  /** Current semver from packaged app or dev package.json resolution. */
  getAppVersion: () => Promise<string>;
  /** Subscribe to auto-update lifecycle for optional in-app notifications. */
  onAppUpdateUiEvent: (listener: (event: AppUpdateUiEvent) => void) => () => void;
  _logToMain: (msg: string) => void;
}
