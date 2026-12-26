import { randomUUID } from "node:crypto";
import { sanitizeSpeechLanguage } from "./speech/speech-language";
import fs from "node:fs/promises";
import path from "node:path";
import {
  getLibraryRootsWriteTarget,
  readActiveLibraryRoots,
  writeLibraryRootsFile,
} from "./library-profiles/library-roots";
import { dropForeignRoots } from "./library-profiles/root-overlap";
import {
  getSharedSettingsPath,
  parseSharedRoots,
  readSharedRoots,
  replaceSharedSettingsFile,
} from "./library-profiles/shared-roots-file";
import {
  AUX_MODEL_OPTIONS,
  DEFAULT_AI_IMAGE_SEARCH_SETTINGS,
  DEFAULT_APP_SETTINGS,
  DEFAULT_FACE_DETECTION_SETTINGS,
  DEFAULT_FOLDER_SCANNING_SETTINGS,
  DEFAULT_MEDIA_VIEWER_SETTINGS,
  DEFAULT_TV_BROADCAST_SETTINGS,
  DEFAULT_PATH_EXTRACTION_SETTINGS,
  DEFAULT_PHOTO_ANALYSIS_SETTINGS,
  DEFAULT_SPEECH_ANALYSIS_SETTINGS,
  DEFAULT_SMART_ALBUM_SETTINGS,
  DEFAULT_WRONG_IMAGE_ROTATION_DETECTION_SETTINGS,
  SMART_ALBUM_EXCLUDABLE_IMAGE_CATEGORY_OPTIONS,
  FACE_DETECTOR_MODEL_OPTIONS,
  type AiImageSearchSettings,
  type AppSettings,
  type DateDisplayFormat,
  type AuxModelKind,
  type FaceAgeGenderModelId,
  type FaceDetectionSettings,
  type FaceDetectorModelId,
  type FaceLandmarkModelId,
  type FolderScanningSettings,
  type ImageOrientationModelId,
  type MediaViewerSettings,
  type TvBroadcastSettings,
  type PathExtractionSettings,
  type PhotoAnalysisSettings,
  type SpeechAnalysisSettings,
  type SmartAlbumRatingOperator,
  type SmartAlbumSettings,
  type WrongImageRotationDetectionSettings,
} from "../src/shared/ipc";
import { sanitizeGuidedExperienceSettings } from "../src/shared/guided-experience-sanitize";
import { sanitizeFolderAiSummaryCacheTtlHours } from "../src/shared/folder-ai-summary-cache";
import { sanitizeFolderDashboardLayout } from "../src/shared/folder-dashboard-layout";
import { sanitizeFolderStatusJobs } from "../src/shared/folder-status";
import { sanitizeNavigationPanelSettings } from "../src/shared/navigation-panel-settings";
import {
  DEFAULT_PIPELINE_CONCURRENCY,
  type PipelineConcurrencyConfig,
  type PipelineConcurrencyGroup,
  type PipelineId,
} from "../src/shared/pipeline-types";

const DEFAULT_SETTINGS: Omit<AppSettings, "clientId"> = DEFAULT_APP_SETTINGS;

/**
 * In-process serializer for settings file I/O. A save can touch two files (the shared settings and
 * the folder list of the active library) and reads one before it writes. Routing every read and
 * write through the same FIFO ensures readers always observe a previously committed snapshot, even
 * when the renderer's auto-persist subscriber and a parallel IPC handler both race to touch settings.
 */
let settingsIoChain: Promise<unknown> = Promise.resolve();
function withSettingsLock<T>(work: () => Promise<T>): Promise<T> {
  const next = settingsIoChain.then(work, work);
  settingsIoChain = next.catch(() => undefined);
  return next;
}

/** Resolves when all reads and writes queued so far are done, failed ones included. */
export async function waitForSettingsWrites(): Promise<void> {
  await settingsIoChain;
}

/**
 * The stored folders of the active library. Unlike `readSettings`, it rejects when the settings file
 * cannot be read, instead of giving no folders. For a damaged or protected list, see `active-library.ts`.
 */
export async function readStoredLibraryRoots(userDataPath: string): Promise<string[]> {
  return withSettingsLock(async () => readActiveLibraryRoots(await readSharedRoots(userDataPath)));
}

export async function readSettings(userDataPath: string): Promise<AppSettings> {
  return withSettingsLock(() => readSettingsLocked(userDataPath));
}

async function readSettingsLocked(userDataPath: string): Promise<AppSettings> {
  const settingsPath = getSharedSettingsPath(userDataPath);

  /** `sidebarCollapsed` is from older versions and only gives the layout of the panel. */
  let parsed: Partial<AppSettings> & { sidebarCollapsed?: unknown } = {};
  let sharedRoots: string[] | null = [];
  try {
    const raw = await fs.readFile(settingsPath, "utf-8");
    sharedRoots = parseSharedRoots(raw);
    parsed = (JSON.parse(raw) as Partial<AppSettings> | null) ?? {};
  } catch {
    // First launch or corrupt file — start from defaults.
  }

  const clientId =
    typeof parsed.clientId === "string" && parsed.clientId.length > 0
      ? parsed.clientId
      : randomUUID();

  const settings: AppSettings = {
    libraryRoots: await readActiveLibraryRoots(sharedRoots),
    navigationPanel: sanitizeNavigationPanelSettings(parsed.navigationPanel, parsed.sidebarCollapsed),
    hideAdvancedSettings:
      typeof parsed.hideAdvancedSettings === "boolean"
        ? parsed.hideAdvancedSettings
        : DEFAULT_SETTINGS.hideAdvancedSettings,
    wrongImageRotationDetection: sanitizeWrongImageRotationDetectionSettings(
      parsed.wrongImageRotationDetection,
      parsed.faceDetection,
      parsed.photoAnalysis,
    ),
    faceDetection: sanitizeFaceDetectionSettings(parsed.faceDetection),
    photoAnalysis: sanitizePhotoAnalysisSettings(parsed.photoAnalysis),
    speechAnalysis: sanitizeSpeechAnalysisSettings(parsed.speechAnalysis),
    folderScanning: sanitizeFolderScanningSettings(parsed.folderScanning, parsed.photoAnalysis),
    smartAlbums: sanitizeSmartAlbumSettings(parsed.smartAlbums),
    aiImageSearch: sanitizeAiImageSearchSettings(parsed.aiImageSearch),
    mediaViewer: sanitizeMediaViewerSettings(parsed.mediaViewer),
    tvBroadcast: sanitizeTvBroadcastSettings(parsed.tvBroadcast),
    pathExtraction: sanitizePathExtractionSettings(parsed.pathExtraction),
    aiInferencePreferredGpuId: sanitizeAiInferencePreferredGpuId(parsed.aiInferencePreferredGpuId),
    pipelineConcurrency: sanitizePipelineConcurrency(parsed.pipelineConcurrency),
    guidedExperience: sanitizeGuidedExperienceSettings(parsed.guidedExperience),
    clientId,
  };

  // Note: do NOT write back to disk here even when `clientId` was missing/changed.
  // `readSettings` is called concurrently with `writeSettings` from multiple paths
  // (renderer auto-persist, IPC handlers, hydration) and an in-flight write would race
  // with a writeback of sanitized DEFAULTS, silently clobbering user-set values
  // (e.g., `folderScanning.writeEmbeddedMetadataOnUserEdit`). The first legitimate
  // `saveSettings` call (renderer hydration's auto-persist or any user save) will
  // persist this clientId; until then, it lives only in memory, which is safe.

  return settings;
}

function sanitizeAiInferencePreferredGpuId(candidate: unknown): string | null {
  if (typeof candidate !== "string") {
    return null;
  }
  const value = candidate.trim();
  if (value.length === 0 || value === "auto") {
    return null;
  }
  if (value.startsWith("dml:")) {
    const idx = Number.parseInt(value.slice(4), 10);
    return Number.isFinite(idx) && idx >= 0 ? `dml:${idx}` : null;
  }
  return null;
}

function sanitizeMediaViewerSettings(candidate: unknown): MediaViewerSettings {
  const value = isRecord(candidate) ? candidate : {};
  return {
    autoPlayVideoOnOpen:
      typeof value.autoPlayVideoOnOpen === "boolean"
        ? value.autoPlayVideoOnOpen
        : DEFAULT_MEDIA_VIEWER_SETTINGS.autoPlayVideoOnOpen,
    skipVideosInSlideshow:
      typeof value.skipVideosInSlideshow === "boolean"
        ? value.skipVideosInSlideshow
        : DEFAULT_MEDIA_VIEWER_SETTINGS.skipVideosInSlideshow,
    dateFormat: sanitizeDateDisplayFormat(value.dateFormat),
  };
}

function sanitizeTvBroadcastSettings(candidate: unknown): TvBroadcastSettings {
  const value = isRecord(candidate) ? candidate : {};
  const portRaw = typeof value.port === "number" ? value.port : Number(value.port);
  let port = DEFAULT_TV_BROADCAST_SETTINGS.port;
  if (Number.isFinite(portRaw)) {
    const rounded = Math.round(portRaw);
    if (rounded >= 1024 && rounded <= 65535) {
      port = rounded;
    }
  }
  return {
    enabled:
      typeof value.enabled === "boolean" ? value.enabled : DEFAULT_TV_BROADCAST_SETTINGS.enabled,
    port,
    requirePin:
      typeof value.requirePin === "boolean"
        ? value.requirePin
        : DEFAULT_TV_BROADCAST_SETTINGS.requirePin,
  };
}

function sanitizeDateDisplayFormat(candidate: unknown): DateDisplayFormat {
  if (candidate === "YYYY-MM-DD" || candidate === "DD.MM.YYYY" || candidate === "MM/DD/YYYY") {
    return candidate;
  }
  return detectDefaultDateDisplayFormat();
}

function detectDefaultDateDisplayFormat(): DateDisplayFormat {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(Date.UTC(2001, 1, 3)));
    const tokens = parts
      .filter((part) => part.type === "year" || part.type === "month" || part.type === "day")
      .map((part) => part.type);
    const order = tokens.join("-");
    if (order === "year-month-day") {
      return "YYYY-MM-DD";
    }
    if (order === "month-day-year") {
      return "MM/DD/YYYY";
    }
    if (order === "day-month-year") {
      return "DD.MM.YYYY";
    }
  } catch {
    // Ignore and use fallback.
  }
  return "DD.MM.YYYY";
}

function sanitizeSmartAlbumRatingStars(candidate: unknown): number | null {
  if (candidate === null) {
    return null;
  }
  if (!Number.isFinite(candidate)) {
    return null;
  }
  return Math.min(5, Math.max(1, Math.trunc(candidate as number)));
}

function sanitizeSmartAlbumRatingOperator(candidate: unknown): SmartAlbumRatingOperator {
  return candidate === "eq" ? "eq" : "gte";
}

function sanitizeSmartAlbumSettings(candidate: unknown): SmartAlbumSettings {
  const value = isRecord(candidate) ? candidate : {};
  const rawExcluded = Array.isArray(value.excludedImageCategories)
    ? value.excludedImageCategories.filter((entry): entry is string => typeof entry === "string")
    : undefined;
  const excludedImageCategories =
    rawExcluded === undefined
      ? DEFAULT_SMART_ALBUM_SETTINGS.excludedImageCategories
      : SMART_ALBUM_EXCLUDABLE_IMAGE_CATEGORY_OPTIONS.map((o) => o.pattern).filter((p) => rawExcluded.includes(p));
  return {
    defaultStarRating:
      "defaultStarRating" in value
        ? sanitizeSmartAlbumRatingStars(value.defaultStarRating)
        : DEFAULT_SMART_ALBUM_SETTINGS.defaultStarRating,
    defaultStarRatingOperator: sanitizeSmartAlbumRatingOperator(
      value.defaultStarRatingOperator ?? DEFAULT_SMART_ALBUM_SETTINGS.defaultStarRatingOperator,
    ),
    defaultAiRating:
      "defaultAiRating" in value
        ? sanitizeSmartAlbumRatingStars(value.defaultAiRating)
        : DEFAULT_SMART_ALBUM_SETTINGS.defaultAiRating,
    defaultAiRatingOperator: sanitizeSmartAlbumRatingOperator(
      value.defaultAiRatingOperator ?? DEFAULT_SMART_ALBUM_SETTINGS.defaultAiRatingOperator,
    ),
    excludedImageCategories,
  };
}

/**
 * Atomic settings write: `writeFileAtomic` writes a sibling temp file, then renames it to the final
 * path, so no reader sees a half-written file and a failed save keeps the old one.
 *
 * `libraryRoots` go to the active library, all other settings to the shared `media-settings.json`.
 * That file also holds the roots of the default library, which a save for another library keeps.
 *
 * New roots that belong to another library are left out. Returns the settings as saved, with the roots
 * of the active library. Roots that could not be saved stay in the result, as the window shows them.
 */
export async function writeSettings(
  userDataPath: string,
  settings: AppSettings,
): Promise<AppSettings> {
  const callerStack = new Error("writeSettings caller").stack ?? "(no stack)";
  return withSettingsLock(() => writeSettingsLocked(userDataPath, settings, callerStack));
}

async function writeSettingsLocked(
  userDataPath: string,
  settings: AppSettings,
  callerStack: string,
): Promise<AppSettings> {
  const target = getLibraryRootsWriteTarget();
  let libraryRoots = settings.libraryRoots;
  /** In the shared file. `null` when it is damaged, `undefined` when it cannot be read. */
  let storedRoots: string[] | null | undefined;
  if (target.kind === "shared") {
    storedRoots = await readSharedRoots(userDataPath).catch(() => undefined);
    // Without the stored roots, nobody knows which ones are new, so none is dropped.
    if (storedRoots) {
      libraryRoots = await dropForeignRoots(userDataPath, storedRoots, libraryRoots);
    }
  } else {
    if (target.kind === "library-file") {
      libraryRoots = await writeLibraryRootsFile(userDataPath, target.filePath, libraryRoots);
    }
    storedRoots = await readSharedRoots(userDataPath);
  }
  // Copies, because the caller still uses `settings` after the save.
  const savedSettings: AppSettings = { ...settings, libraryRoots };
  const sharedSettings: AppSettings =
    target.kind === "shared" ? savedSettings : { ...settings, libraryRoots: storedRoots ?? [] };
  await replaceSharedSettingsFile(userDataPath, sharedSettings, storedRoots === null);
  if (process.env.EMK_E2E_RUN_PIPELINES_UI === "1") {
    const logPath = path.join(userDataPath, "settings-writes.log");
    await fs.appendFile(
      logPath,
      `${new Date().toISOString()} writeEmbedded=${settings.folderScanning.writeEmbeddedMetadataOnUserEdit} ` +
        `roots=${libraryRoots.length}\n${callerStack}\n---\n`,
      "utf-8",
    );
  }
  return savedSettings;
}

const VALID_DETECTOR_IDS = new Set<FaceDetectorModelId>(
  FACE_DETECTOR_MODEL_OPTIONS.map((option) => option.id),
);

function sanitizeDetectorModel(candidate: unknown): FaceDetectorModelId {
  if (typeof candidate === "string" && VALID_DETECTOR_IDS.has(candidate as FaceDetectorModelId)) {
    return candidate as FaceDetectorModelId;
  }
  return DEFAULT_FACE_DETECTION_SETTINGS.detectorModel;
}

function sanitizeFaceDetectionSettings(candidate: unknown): FaceDetectionSettings {
  const value = isRecord(candidate) ? candidate : {};
  return {
    detectorModel: sanitizeDetectorModel(value.detectorModel),
    detectFacesInVideoFiles:
      typeof value.detectFacesInVideoFiles === "boolean"
        ? value.detectFacesInVideoFiles
        : DEFAULT_FACE_DETECTION_SETTINGS.detectFacesInVideoFiles,
    videoFaceSampleIntervalSec: clampToRange(
      asNumber(value.videoFaceSampleIntervalSec),
      0.25,
      5,
      DEFAULT_FACE_DETECTION_SETTINGS.videoFaceSampleIntervalSec,
    ),
    minConfidenceThreshold: clampToRange(
      asNumber(value.minConfidenceThreshold),
      0,
      1,
      DEFAULT_FACE_DETECTION_SETTINGS.minConfidenceThreshold,
    ),
    minFaceBoxShortSideRatio: clampToRange(
      asNumber(value.minFaceBoxShortSideRatio),
      0,
      1,
      DEFAULT_FACE_DETECTION_SETTINGS.minFaceBoxShortSideRatio,
    ),
    faceBoxOverlapMergeRatio: clampToRange(
      asNumber(value.faceBoxOverlapMergeRatio),
      0,
      1,
      DEFAULT_FACE_DETECTION_SETTINGS.faceBoxOverlapMergeRatio,
    ),
    faceRecognitionSimilarityThreshold: clampToRange(
      asNumber(value.faceRecognitionSimilarityThreshold),
      0,
      1,
      DEFAULT_FACE_DETECTION_SETTINGS.faceRecognitionSimilarityThreshold,
    ),
    faceGroupPairwiseSimilarityThreshold: clampToRange(
      asNumber(value.faceGroupPairwiseSimilarityThreshold),
      0,
      1,
      DEFAULT_FACE_DETECTION_SETTINGS.faceGroupPairwiseSimilarityThreshold,
    ),
    faceGroupMinSize: Math.round(
      clampToRange(
        asNumber(value.faceGroupMinSize),
        2,
        500,
        DEFAULT_FACE_DETECTION_SETTINGS.faceGroupMinSize,
      ),
    ),
    mainSubjectMinSizeRatioToLargest: clampToRange(
      asNumber(value.mainSubjectMinSizeRatioToLargest),
      0,
      1,
      DEFAULT_FACE_DETECTION_SETTINGS.mainSubjectMinSizeRatioToLargest,
    ),
    mainSubjectMinImageAreaRatio: clampToRange(
      asNumber(value.mainSubjectMinImageAreaRatio),
      0,
      1,
      DEFAULT_FACE_DETECTION_SETTINGS.mainSubjectMinImageAreaRatio,
    ),
    preserveTaggedFacesMinIoU: clampToRange(
      asNumber(value.preserveTaggedFacesMinIoU),
      0,
      1,
      DEFAULT_FACE_DETECTION_SETTINGS.preserveTaggedFacesMinIoU,
    ),
    keepUnmatchedTaggedFaces:
      typeof value.keepUnmatchedTaggedFaces === "boolean"
        ? value.keepUnmatchedTaggedFaces
        : DEFAULT_FACE_DETECTION_SETTINGS.keepUnmatchedTaggedFaces,
    imageOrientationDetection: {
      model: sanitizeAuxToggle(
        value.imageOrientationDetection,
        "orientation",
        { enabled: true, model: DEFAULT_FACE_DETECTION_SETTINGS.imageOrientationDetection.model },
      ).model,
    },
    faceLandmarkRefinement: (() => {
      const refined = sanitizeAuxToggle(
        value.faceLandmarkRefinement,
        "landmarks",
        DEFAULT_FACE_DETECTION_SETTINGS.faceLandmarkRefinement,
      );
      // Landmark refinement stays on; Settings UI toggle is hidden (see DesktopSettingsSection).
      return { ...refined, enabled: true };
    })(),
    faceAgeGenderDetection: sanitizeAuxToggle(
      value.faceAgeGenderDetection,
      "age-gender",
      DEFAULT_FACE_DETECTION_SETTINGS.faceAgeGenderDetection,
    ),
    showAiAgeGenderInFaceTagsPanel:
      typeof value.showAiAgeGenderInFaceTagsPanel === "boolean"
        ? value.showAiAgeGenderInFaceTagsPanel
        : DEFAULT_FACE_DETECTION_SETTINGS.showAiAgeGenderInFaceTagsPanel,
  };
}

function sanitizeAuxToggle<
  Id extends ImageOrientationModelId | FaceLandmarkModelId | FaceAgeGenderModelId,
>(
  candidate: unknown,
  kind: AuxModelKind,
  fallback: { enabled: boolean; model: Id },
): { enabled: boolean; model: Id } {
  const value = isRecord(candidate) ? candidate : {};
  const validIds = new Set<string>(
    AUX_MODEL_OPTIONS.filter((option) => option.kind === kind).map((option) => option.id),
  );
  const modelCandidate =
    typeof value.model === "string" && validIds.has(value.model)
      ? (value.model as Id)
      : fallback.model;
  return {
    enabled: typeof value.enabled === "boolean" ? value.enabled : fallback.enabled,
    model: modelCandidate,
  };
}

function sanitizeSpeechAnalysisSettings(candidate: unknown): SpeechAnalysisSettings {
  if (!candidate || typeof candidate !== "object") {
    return { ...DEFAULT_SPEECH_ANALYSIS_SETTINGS };
  }
  const value = candidate as Partial<SpeechAnalysisSettings>;
  const silenceMinMs =
    typeof value.silenceMinMs === "number" && Number.isFinite(value.silenceMinMs)
      ? Math.max(0, Math.min(60_000, Math.round(value.silenceMinMs)))
      : DEFAULT_SPEECH_ANALYSIS_SETTINGS.silenceMinMs;
  const fillerWords =
    typeof value.fillerWords === "string" && value.fillerWords.trim().length > 0
      ? value.fillerWords
      : DEFAULT_SPEECH_ANALYSIS_SETTINGS.fillerWords;
  return {
    enabled: value.enabled === true,
    indexForSearch: value.indexForSearch !== false,
    language: sanitizeSpeechLanguage(value.language),
    wordTimestamps: value.wordTimestamps === true,
    includeSilenceSpans: value.includeSilenceSpans !== false,
    silenceMinMs,
    fillerDetection: value.fillerDetection === true,
    fillerWords,
  };
}

function sanitizeFolderScanningSettings(
  candidate: unknown,
  legacyPhotoAnalysis: unknown,
): FolderScanningSettings {
  const value = isRecord(candidate) ? candidate : {};
  const legacyPhoto = isRecord(legacyPhotoAnalysis) ? legacyPhotoAnalysis : {};
  return {
    showFolderAiSummaryWhenSelectingEmptyFolder:
      typeof value.showFolderAiSummaryWhenSelectingEmptyFolder === "boolean"
        ? value.showFolderAiSummaryWhenSelectingEmptyFolder
        : DEFAULT_FOLDER_SCANNING_SETTINGS.showFolderAiSummaryWhenSelectingEmptyFolder,
    runFullMetadataScanWhenLibraryRootAdded:
      typeof value.runFullMetadataScanWhenLibraryRootAdded === "boolean"
        ? value.runFullMetadataScanWhenLibraryRootAdded
        : DEFAULT_FOLDER_SCANNING_SETTINGS.runFullMetadataScanWhenLibraryRootAdded,
    autoMetadataScanOnSelectMaxFiles: clampToRange(
      asNumber(value.autoMetadataScanOnSelectMaxFiles),
      0,
      1_000_000,
      DEFAULT_FOLDER_SCANNING_SETTINGS.autoMetadataScanOnSelectMaxFiles,
    ),
    writeEmbeddedMetadataOnUserEdit:
      typeof value.writeEmbeddedMetadataOnUserEdit === "boolean"
        ? value.writeEmbeddedMetadataOnUserEdit
        : DEFAULT_FOLDER_SCANNING_SETTINGS.writeEmbeddedMetadataOnUserEdit,
    detectLocationFromGps:
      typeof value.detectLocationFromGps === "boolean"
        ? value.detectLocationFromGps
        : DEFAULT_FOLDER_SCANNING_SETTINGS.detectLocationFromGps,
    markFolderScanOutdatedAfterDays: Math.round(
      clampToRange(
        asNumber(value.markFolderScanOutdatedAfterDays),
        1,
        365,
        DEFAULT_FOLDER_SCANNING_SETTINGS.markFolderScanOutdatedAfterDays,
      ),
    ),
    folderAiSummaryCacheTtlHours: sanitizeFolderAiSummaryCacheTtlHours(value.folderAiSummaryCacheTtlHours),
    folderDashboardLayout: sanitizeFolderDashboardLayout(value.folderDashboardLayout),
    folderStatusJobs: sanitizeFolderStatusJobs(
      value.folderStatusJobs,
      legacyPhoto.folderIconWhenPhotoAnalysisPending,
    ),
    quickScanMovedFileMatchMode:
      value.quickScanMovedFileMatchMode === "content-hash"
        ? "content-hash"
        : DEFAULT_FOLDER_SCANNING_SETTINGS.quickScanMovedFileMatchMode,
    faceSummaryCardToneMode:
      value.faceSummaryCardToneMode === "primary" ||
      value.faceSummaryCardToneMode === "worst" ||
      value.faceSummaryCardToneMode === "balanced"
        ? value.faceSummaryCardToneMode
        : DEFAULT_FOLDER_SCANNING_SETTINGS.faceSummaryCardToneMode,
    summaryCardDetailLevelByCard: sanitizeSummaryCardDetailLevels(value.summaryCardDetailLevelByCard),
  };
}

const SUMMARY_CARD_IDS = ["photo", "face", "semantic", "rotation", "speech", "geo"] as const;

function sanitizeSummaryCardDetailLevels(
  candidate: unknown,
): FolderScanningSettings["summaryCardDetailLevelByCard"] {
  if (!isRecord(candidate)) return {};
  const levels: FolderScanningSettings["summaryCardDetailLevelByCard"] = {};
  for (const cardId of SUMMARY_CARD_IDS) {
    const level = candidate[cardId];
    if (level === "summary" || level === "details") levels[cardId] = level;
  }
  return levels;
}

function sanitizeAiImageSearchSettings(candidate: unknown): AiImageSearchSettings {
  const value = isRecord(candidate) ? candidate : {};
  const legacySingle = asNumber(value.hideResultsBelowSimilarity);
  const vlmExplicit = asNumber(value.hideResultsBelowVlmSimilarity);
  const vlm = clampToRange(
    vlmExplicit,
    0,
    1,
    legacySingle !== null && vlmExplicit === null
      ? legacySingle
      : DEFAULT_AI_IMAGE_SEARCH_SETTINGS.hideResultsBelowVlmSimilarity,
  );
  const desc = clampToRange(
    asNumber(value.hideResultsBelowDescriptionSimilarity),
    0,
    1,
    DEFAULT_AI_IMAGE_SEARCH_SETTINGS.hideResultsBelowDescriptionSimilarity,
  );
  const keywordMatchThresholdVlm = clampToRange(
    asNumber(value.keywordMatchThresholdVlm),
    0,
    1,
    DEFAULT_AI_IMAGE_SEARCH_SETTINGS.keywordMatchThresholdVlm,
  );
  const keywordMatchThresholdDescription = clampToRange(
    asNumber(value.keywordMatchThresholdDescription),
    0,
    1,
    DEFAULT_AI_IMAGE_SEARCH_SETTINGS.keywordMatchThresholdDescription,
  );

  return {
    hideResultsBelowVlmSimilarity: vlm,
    hideResultsBelowDescriptionSimilarity: desc,
    searchPromptTranslationModel:
      typeof value.searchPromptTranslationModel === "string" &&
      value.searchPromptTranslationModel.trim().length > 0
        ? value.searchPromptTranslationModel.trim()
        : DEFAULT_AI_IMAGE_SEARCH_SETTINGS.searchPromptTranslationModel,
    keywordMatchReranking:
      typeof value.keywordMatchReranking === "boolean"
        ? value.keywordMatchReranking
        : DEFAULT_AI_IMAGE_SEARCH_SETTINGS.keywordMatchReranking,
    keywordMatchThresholdVlm,
    keywordMatchThresholdDescription,
  };
}

function sanitizePhotoAnalysisSettings(candidate: unknown): PhotoAnalysisSettings {
  const value = isRecord(candidate) ? candidate : {};
  return {
    model:
      typeof value.model === "string" && value.model.trim().length > 0
        ? value.model.trim()
        : DEFAULT_PHOTO_ANALYSIS_SETTINGS.model,
    analysisTimeoutPerImageSec: clampToRange(
      asNumber(value.analysisTimeoutPerImageSec),
      10,
      1800,
      DEFAULT_PHOTO_ANALYSIS_SETTINGS.analysisTimeoutPerImageSec,
    ),
    downscaleBeforeLlm:
      typeof value.downscaleBeforeLlm === "boolean"
        ? value.downscaleBeforeLlm
        : DEFAULT_PHOTO_ANALYSIS_SETTINGS.downscaleBeforeLlm,
    downscaleLongestSidePx: clampToRange(
      asNumber(value.downscaleLongestSidePx),
      256,
      8192,
      DEFAULT_PHOTO_ANALYSIS_SETTINGS.downscaleLongestSidePx,
    ),
    enableTwoPassRotationConsistency:
      typeof value.enableTwoPassRotationConsistency === "boolean"
        ? value.enableTwoPassRotationConsistency
        : DEFAULT_PHOTO_ANALYSIS_SETTINGS.enableTwoPassRotationConsistency,
    extractInvoiceData:
      typeof value.extractInvoiceData === "boolean"
        ? value.extractInvoiceData
        : DEFAULT_PHOTO_ANALYSIS_SETTINGS.extractInvoiceData,
  };
}

function sanitizeWrongImageRotationDetectionSettings(
  candidate: unknown,
  legacyFaceDetection: unknown,
  legacyPhotoAnalysis: unknown,
): WrongImageRotationDetectionSettings {
  const value = isRecord(candidate) ? candidate : {};
  const legacyFace = isRecord(legacyFaceDetection) ? legacyFaceDetection : {};
  const legacyOrientation = isRecord(legacyFace.imageOrientationDetection)
    ? legacyFace.imageOrientationDetection
    : {};
  const legacyPhoto = isRecord(legacyPhotoAnalysis) ? legacyPhotoAnalysis : {};

  const enabled =
    typeof value.enabled === "boolean"
      ? value.enabled
      : typeof legacyOrientation.enabled === "boolean"
        ? legacyOrientation.enabled
        : DEFAULT_WRONG_IMAGE_ROTATION_DETECTION_SETTINGS.enabled;

  const useFaceLandmarkFeaturesFallback =
    typeof value.useFaceLandmarkFeaturesFallback === "boolean"
      ? value.useFaceLandmarkFeaturesFallback
      : typeof legacyPhoto.useFaceFeaturesForRotation === "boolean"
        ? legacyPhoto.useFaceFeaturesForRotation
        : DEFAULT_WRONG_IMAGE_ROTATION_DETECTION_SETTINGS.useFaceLandmarkFeaturesFallback;

  return {
    enabled,
    minConfidenceThreshold: clampToRange(
      asNumber(value.minConfidenceThreshold),
      0,
      1,
      DEFAULT_WRONG_IMAGE_ROTATION_DETECTION_SETTINGS.minConfidenceThreshold,
    ),
    useFaceLandmarkFeaturesFallback,
  };
}

function sanitizePathExtractionSettings(candidate: unknown): PathExtractionSettings {
  const value = isRecord(candidate) ? candidate : {};
  const legacyLlm =
    typeof value.llmModel === "string" && value.llmModel.trim().length > 0 ? value.llmModel.trim() : null;
  const primaryRaw = typeof value.llmModelPrimary === "string" ? value.llmModelPrimary.trim() : "";
  const fallbackRaw = typeof value.llmModelFallback === "string" ? value.llmModelFallback.trim() : "";

  return {
    extractDates:
      typeof value.extractDates === "boolean"
        ? value.extractDates
        : DEFAULT_PATH_EXTRACTION_SETTINGS.extractDates,
    useLlm:
      typeof value.useLlm === "boolean"
        ? value.useLlm
        : DEFAULT_PATH_EXTRACTION_SETTINGS.useLlm,
    llmModelPrimary:
      primaryRaw.length > 0
        ? primaryRaw
        : legacyLlm ?? DEFAULT_PATH_EXTRACTION_SETTINGS.llmModelPrimary,
    llmModelFallback:
      fallbackRaw.length > 0 ? fallbackRaw : DEFAULT_PATH_EXTRACTION_SETTINGS.llmModelFallback,
  };
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clampToRange(value: number | null, min: number, max: number, fallback: number): number {
  if (value === null) return fallback;
  return Math.max(min, Math.min(max, value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const VALID_CONCURRENCY_GROUPS: ReadonlyArray<PipelineConcurrencyGroup> = ["gpu", "ollama", "cpu", "io", "speech"];

function sanitizePipelineConcurrency(candidate: unknown): PipelineConcurrencyConfig {
  const value = isRecord(candidate) ? candidate : {};
  const groupLimitsCandidate = isRecord(value.groupLimits) ? value.groupLimits : {};
  const groupLimits: PipelineConcurrencyConfig["groupLimits"] = {
    ...DEFAULT_PIPELINE_CONCURRENCY.groupLimits,
  };
  for (const group of VALID_CONCURRENCY_GROUPS) {
    const supplied = groupLimitsCandidate[group];
    if (typeof supplied === "number" && Number.isFinite(supplied)) {
      groupLimits[group] = Math.max(1, Math.min(8, Math.floor(supplied)));
    }
  }

  let perPipelineGroupOverride: PipelineConcurrencyConfig["perPipelineGroupOverride"];
  if (isRecord(value.perPipelineGroupOverride)) {
    const overrides: NonNullable<PipelineConcurrencyConfig["perPipelineGroupOverride"]> = {};
    for (const [key, raw] of Object.entries(value.perPipelineGroupOverride)) {
      if (
        typeof raw === "string" &&
        VALID_CONCURRENCY_GROUPS.includes(raw as PipelineConcurrencyGroup)
      ) {
        overrides[key as PipelineId] = raw as PipelineConcurrencyGroup;
      }
    }
    if (Object.keys(overrides).length > 0) {
      perPipelineGroupOverride = overrides;
    }
  }

  return { groupLimits, perPipelineGroupOverride };
}
