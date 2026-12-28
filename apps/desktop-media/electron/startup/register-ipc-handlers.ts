import { ipcMain } from "electron";
import { registerAppUpdaterIpc } from "../app-updater";
import { registerAlbumHandlers } from "../ipc/album-handlers";
import { registerDatabaseStartupHandlers } from "../ipc/database-startup-handlers";
import { registerDocumentsHandlers } from "../ipc/documents-handlers";
import { registerFaceDetectionHandlers } from "../ipc/face-detection-handlers";
import { registerFaceEmbeddingHandlers } from "../ipc/face-embedding-handlers";
import { registerFaceTagsHandlers } from "../ipc/face-tags-handlers";
import { registerFolderAiSummaryHandlers } from "../ipc/folder-ai-summary-handlers";
import { registerFolderDuplicateScanHandlers } from "../ipc/folder-duplicate-scan-handlers";
import { registerFolderRecordsHandlers } from "../ipc/folder-records-handlers";
import { registerFsHandlers } from "../ipc/fs-handlers";
import { registerGeocoderHandlers } from "../ipc/geocoder-handlers";
import { registerLibraryProfileHandlers } from "../ipc/library-profile-handlers";
import { registerMediaItemMutationHandlers } from "../ipc/media-item-mutation-handlers";
import { registerMetadataScanHandlers } from "../ipc/metadata-scan-handlers";
import { registerParentFolderMediaCountHandlers } from "../ipc/parent-folder-media-count-handlers";
import { registerPathAnalysisHandlers } from "../ipc/path-analysis-handlers";
import { registerPhotoAnalysisHandlers } from "../ipc/photo-analysis-handlers";
import { registerPipelineOrchestrationHandlers } from "../ipc/pipeline-orchestration-handlers";
import { registerRatingReviewHandlers } from "../ipc/rating-review-handlers";
import { registerRotationReviewHandlers } from "../ipc/rotation-review-handlers";
import { registerSemanticSearchHandlers } from "../ipc/semantic-search-handlers";
import { registerSimilarImagesHandlers } from "../ipc/similar-images-handlers";
import { registerSpeechHandlers } from "../ipc/speech-handlers";
import { registerTvBroadcastHandlers } from "../ipc/tv-broadcast-handlers";
import { registerAllPipelineDefinitions } from "../pipelines/definitions";

export function registerAllIpcHandlers(): void {
  registerAllPipelineDefinitions();
  registerAppUpdaterIpc();
  registerDatabaseStartupHandlers();
  registerLibraryProfileHandlers();
  registerFolderRecordsHandlers();
  registerFsHandlers();
  registerPhotoAnalysisHandlers();
  registerFaceDetectionHandlers();
  registerFaceTagsHandlers();
  registerFaceEmbeddingHandlers();
  registerSemanticSearchHandlers();
  registerSimilarImagesHandlers();
  registerMetadataScanHandlers();
  registerPathAnalysisHandlers();
  registerFolderAiSummaryHandlers();
  registerMediaItemMutationHandlers();
  registerRatingReviewHandlers();
  registerRotationReviewHandlers();
  registerGeocoderHandlers();
  registerSpeechHandlers();
  registerAlbumHandlers();
  registerDocumentsHandlers();
  registerFolderDuplicateScanHandlers();
  registerParentFolderMediaCountHandlers();
  registerPipelineOrchestrationHandlers();
  registerTvBroadcastHandlers();
  ipcMain.on("renderer:log", () => {
    /* Renderer log relay disabled — avoid console.log noise in main. */
  });
}
