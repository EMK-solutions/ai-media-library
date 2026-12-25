import type {
  FolderAiCoverageReport,
  FolderAiPipelineCounts,
  FolderAiSidebarRollup,
} from "../../src/shared/ipc";
import type { VisualLibrary } from "./visual-library";

export const IMAGES = 148;
export const VIDEOS = 2;

export interface FolderState {
  rollup: FolderAiSidebarRollup;
  search: number;
  searchFailed?: number;
  /** Every photo and video failed face detection. Leave the done counts at 0. */
  facesFailed?: boolean;
  imageFaces: number;
  videoFaces: number;
  analysis: number;
  analysisFailed?: number;
  rotation: number;
  rotationFailed?: number;
  wronglyRotated?: number;
  speech: number;
  withGps: number;
  located: number;
}

const HALF_DONE: FolderState = {
  rollup: "partial",
  search: IMAGES,
  imageFaces: 92,
  videoFaces: 1,
  analysis: 0,
  rotation: 0,
  speech: 0,
  withGps: 96,
  located: 0,
};

/** `rollup` is what `folderCoverageToSidebarRollup` gives for the same counts. */
export const FOLDER_STATES: Record<keyof VisualLibrary, FolderState> = {
  root: {
    ...HALF_DONE,
    rotation: IMAGES,
    wronglyRotated: 6,
    speech: 1,
    withGps: 80,
    located: 60,
  },
  done: {
    rollup: "all_done",
    search: IMAGES,
    imageFaces: IMAGES,
    videoFaces: VIDEOS,
    analysis: IMAGES,
    rotation: IMAGES,
    speech: VIDEOS,
    withGps: 120,
    located: 120,
  },
  inProgress: HALF_DONE,
  failed: {
    rollup: "all_done",
    search: IMAGES - 3,
    searchFailed: 3,
    imageFaces: IMAGES,
    videoFaces: VIDEOS,
    analysis: IMAGES,
    rotation: IMAGES - 2,
    rotationFailed: 2,
    speech: VIDEOS,
    withGps: 110,
    located: 110,
  },
  notStarted: {
    rollup: "not_done",
    search: 0,
    imageFaces: 0,
    videoFaces: 0,
    analysis: 0,
    rotation: 0,
    speech: 0,
    withGps: 0,
    located: 0,
  },
  photoWaiting: {
    rollup: "photo_analysis_waiting",
    search: IMAGES,
    imageFaces: IMAGES,
    videoFaces: VIDEOS,
    analysis: 40,
    rotation: IMAGES,
    speech: VIDEOS,
    withGps: 130,
    located: 130,
  },
  longName: HALF_DONE,
};

/** The same library, but no file of the folder "notStarted" could be processed. */
export const FOLDER_STATES_WITH_ALL_FAILED: typeof FOLDER_STATES = {
  ...FOLDER_STATES,
  notStarted: {
    ...FOLDER_STATES.notStarted,
    rollup: "failed",
    searchFailed: IMAGES,
    facesFailed: true,
    analysisFailed: IMAGES,
  },
};

function label(processed: number, total: number): FolderAiPipelineCounts["label"] {
  if (total === 0) return "empty";
  if (processed === 0) return "not_done";
  return processed === total ? "done" : "partial";
}

function counts(doneCount: number, totalImages: number, failedCount = 0): FolderAiPipelineCounts {
  return { doneCount, failedCount, totalImages, label: label(doneCount + failedCount, totalImages) };
}

function facePresence(analyzed: number): Partial<FolderAiPipelineCounts> {
  return {
    imagesWithFacesCount: Math.round(analyzed * 0.7),
    imagesWithTaggedFacesCount: Math.round(analyzed * 0.45),
    imagesWithSuggestedFacesCount: Math.round(analyzed * 0.15),
  };
}

export function coverageReport(folderPath: string, state: FolderState): FolderAiCoverageReport {
  const { withGps, located } = state;
  const presence = facePresence(state.imageFaces);
  const failedFaces = (total: number): number => (state.facesFailed ? total : 0);
  return {
    folderPath,
    recursive: true,
    totalImages: IMAGES,
    photo: counts(state.analysis, IMAGES, state.analysisFailed),
    face: {
      ...counts(state.imageFaces + state.videoFaces, IMAGES + VIDEOS, failedFaces(IMAGES + VIDEOS)),
      ...presence,
    },
    faceKinds: {
      images: { ...counts(state.imageFaces, IMAGES, failedFaces(IMAGES)), ...presence },
      videos: { ...counts(state.videoFaces, VIDEOS, failedFaces(VIDEOS)), ...facePresence(state.videoFaces) },
      videosInScope: true,
    },
    semantic: counts(state.search, IMAGES, state.searchFailed),
    rotation: { ...counts(state.rotation, IMAGES, state.rotationFailed), issueCount: state.wronglyRotated ?? 0 },
    speech: {
      ...counts(state.speech, VIDEOS),
      videosWithoutVoiceCount: 0,
      speechMissingSearchCount: 0,
      languageCount: state.speech,
      topLanguages: ["en", "de"].slice(0, state.speech).map((code) => ({ code, count: 1 })),
    },
    geo: {
      images: {
        total: IMAGES,
        withGpsCount: withGps,
        withoutGpsCount: IMAGES - withGps,
        locationDetailsDoneCount: located,
      },
      videos: { total: VIDEOS, withGpsCount: 0, withoutGpsCount: VIDEOS, locationDetailsDoneCount: 0 },
      locationDetails: { doneCount: located, totalWithGps: withGps, label: label(located, withGps) },
      pathLlmLocationDetails: {
        doneCount: state.analysis,
        totalImages: IMAGES,
        filesWithCountry: state.analysis,
        filesWithArea: Math.round(state.analysis * 0.6),
        filesWithCity: Math.round(state.analysis * 0.5),
        label: label(state.analysis, IMAGES),
      },
    },
  };
}
