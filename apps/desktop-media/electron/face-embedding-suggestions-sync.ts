import { app } from "electron";
import {
  refreshAllSuggestionsWithProgress,
  type RefreshAllSuggestionsProgress,
} from "./db/person-suggestions";
import { readSettings } from "./storage";

/** Rebuild unconfirmed person suggestions after new face embeddings are stored. */
export async function refreshPersonSuggestionsAfterEmbeddings(
  onProgress?: (progress: RefreshAllSuggestionsProgress) => void,
): Promise<number> {
  const settings = await readSettings(app.getPath("userData"));
  return refreshAllSuggestionsWithProgress(
    {
      threshold: settings.faceDetection.faceRecognitionSimilarityThreshold,
    },
    onProgress,
  ).totalSuggestions;
}
