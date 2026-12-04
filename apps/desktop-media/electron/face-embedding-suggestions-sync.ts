import { app } from "electron";
import { refreshAllSuggestionsCooperative } from "./db/person-suggestions-batch";
import type { RefreshAllSuggestionsProgress } from "./db/person-suggestions";
import { readSettings } from "./storage";

/** Rebuild unconfirmed person suggestions after new face embeddings are stored. */
export async function refreshPersonSuggestionsAfterEmbeddings(
  onProgress?: (progress: RefreshAllSuggestionsProgress) => void,
  signal?: AbortSignal,
): Promise<number> {
  const settings = await readSettings(app.getPath("userData"));
  const result = await refreshAllSuggestionsCooperative(
    {
      threshold: settings.faceDetection.faceRecognitionSimilarityThreshold,
    },
    onProgress,
    () => signal?.aborted === true,
  );
  return result.totalSuggestions;
}
