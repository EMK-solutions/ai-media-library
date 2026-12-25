import path from "node:path";
import type {
  FolderAiSummaryOverview,
  FolderAiSummaryOverviewReport,
  FolderFaceSummary,
  FolderTreeQuickScanResult,
  FolderTreeQuickScanSubfolderStats,
  FolderTreeScanSummary,
} from "../../src/shared/ipc";
import { IMAGES, VIDEOS, type FolderState } from "./folder-state-reports";

const FILES = IMAGES + VIDEOS;
export const FIXED_TIME = "2026-05-17T10:00:00.000Z";

export function faceSummary(folderPath: string, state: FolderState): FolderFaceSummary {
  const share = (part: number): number => Math.round(state.imageFaces * part);
  const detectedFaces = share(1.6);
  const confirmedTaggedFaces = share(0.9);
  const childFaces = share(0.4);
  return {
    folderPath,
    recursive: true,
    totalImages: IMAGES,
    faceAnalyzedImages: state.imageFaces,
    faceFailedImages: 0,
    imagesWithFaces: share(0.7),
    detectedFaces,
    confirmedTaggedFaces,
    suggestedUntaggedFaces: share(0.2),
    taggedFaces: confirmedTaggedFaces,
    untaggedFaces: detectedFaces - confirmedTaggedFaces,
    imagesWithDirectPersonTag: 0,
    facesWithAgeGender: detectedFaces,
    facesMissingAgeGender: 0,
    childFaces,
    adultFaces: detectedFaces - childFaces,
    oneMainSubjectWithBackgroundFaces: share(0.05),
    totalVideos: VIDEOS,
    faceAnalyzedVideos: state.videoFaces,
    videosWithFaces: state.videoFaces,
    faceCountHistogram: {
      oneFace: share(0.3),
      twoFaces: share(0.2),
      threeFaces: share(0.1),
      fourFaces: share(0.06),
      fiveOrMoreFaces: share(0.04),
    },
    mainSubjectHistogram: {
      oneMainSubject: share(0.35),
      twoMainSubjects: share(0.2),
      threeMainSubjects: share(0.1),
      fourMainSubjects: share(0.03),
      fiveOrMoreMainSubjects: share(0.02),
    },
    topPersonTags: [],
  };
}

/** The file counts come from the real scan otherwise, and would not fit the mocked coverage. */
export function overviewReport(folderPath: string, hasDirectSubfolders: boolean): FolderAiSummaryOverviewReport {
  const overview = (recursive: boolean): FolderAiSummaryOverview => ({
    folderPath,
    recursive,
    totalImages: IMAGES,
    totalVideos: VIDEOS,
    scanFreshness: {
      lastMetadataScanCompletedAt: null,
      oldestFolderScanCompletedAt: null,
      oldestMetadataExtractedAt: null,
      lastMetadataExtractedAt: FIXED_TIME,
      scannedCount: FILES,
      unscannedCount: 0,
      totalMedia: FILES,
      folderTreeQuickScan: null,
    },
  });
  return {
    selectedWithSubfolders: overview(true),
    selectedDirectOnly: overview(false),
    hasDirectSubfolders,
    subfolders: [],
  };
}

export function treeScanSummary(subfolders: string[]): FolderTreeScanSummary {
  const folderCount = Math.max(1, subfolders.length);
  const stats = (folders: number): FolderTreeQuickScanSubfolderStats => ({
    newFileCount: 0,
    modifiedFileCount: 0,
    deletedFileCount: 0,
    movedFileCount: 0,
    foldersWithDirectMediaOnDisk: folders,
    foldersWithFolderScanRecord: folders,
  });
  const quickScan: FolderTreeQuickScanResult = {
    ultraFastScanMs: 1,
    normalScanMs: 1,
    normalTotalMs: 1,
    ultraChangedFolderCount: 0,
    ultraFoldersScanned: folderCount + 1,
    ultraBaselineSeeded: false,
    treeFoldersWithDirectMediaOnDiskCount: folderCount,
    treeFoldersWithMetadataFolderScanCount: folderCount,
    oldestMetadataFolderScanAtAmongWalkedFolders: null,
    newFileCount: 0,
    modifiedFileCount: 0,
    deletedFileCount: 0,
    movedFileCount: 0,
    newOrModifiedFolderCount: 0,
    movedMatchModeUsed: "name-size",
    deletedSamplePaths: [],
    movedItems: [],
    newSamplePaths: [],
    modifiedSamplePaths: [],
    quickScanMediaFileCount: FILES,
    fullScanMediaFileCount: FILES,
    filesMissingFingerprintCount: 0,
    foldersWithMissingFingerprintCount: 0,
  };
  return {
    hasDirectSubfolders: subfolders.length > 0,
    quickScan,
    quickScanBreakdown: {
      selectedTree: stats(folderCount),
      selectedDirectOnly: stats(0),
      subfolders: subfolders.map((folderPath) => ({ ...stats(1), folderPath, name: path.basename(folderPath) })),
    },
  };
}
