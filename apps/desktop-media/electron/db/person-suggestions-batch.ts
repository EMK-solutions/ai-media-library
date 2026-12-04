import { DEFAULT_FACE_DETECTION_SETTINGS } from "../../src/shared/ipc";
import { getDesktopDatabase } from "./client";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import type {
  RefreshAllSuggestionsProgress,
  RefreshAllSuggestionsResult,
} from "./person-suggestions";
import {
  parseEmbeddingVector,
  writeSuggestionsForTag,
  type CachedFace,
} from "./person-suggestion-score";

const MAX_FACES_PER_REFRESH = 50_000;

/**
 * Score every person against one in-memory copy of untagged face embeddings.
 * The old path re-read and parsed that table once per person (several seconds each).
 */
export function refreshAllSuggestionsFromCache(
  options: { threshold?: number; libraryId?: string } = {},
  onProgress?: (progress: RefreshAllSuggestionsProgress) => void,
): RefreshAllSuggestionsResult {
  return scoreAllTags(options, onProgress);
}

export async function refreshAllSuggestionsCooperative(
  options: { threshold?: number; libraryId?: string } = {},
  onProgress?: (progress: RefreshAllSuggestionsProgress) => void,
  isCancelled?: () => boolean,
): Promise<RefreshAllSuggestionsResult> {
  const { libraryId, threshold, tags, faces } = prepareSuggestionRefresh(options);
  const totalTags = tags.length;
  let totalSuggestions = 0;
  let processedTags = 0;
  onProgress?.({ processedTags, totalTags, suggestionsWritten: totalSuggestions });
  for (const tag of tags) {
    if (isCancelled?.()) break;
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    if (isCancelled?.()) break;
    totalSuggestions += writeSuggestionsForTag(tag.tag_id, faces, threshold, libraryId);
    processedTags += 1;
    onProgress?.({ processedTags, totalTags, suggestionsWritten: totalSuggestions });
  }
  return { totalSuggestions, totalTags };
}

function scoreAllTags(
  options: { threshold?: number; libraryId?: string },
  onProgress?: (progress: RefreshAllSuggestionsProgress) => void,
): RefreshAllSuggestionsResult {
  const { libraryId, threshold, tags, faces } = prepareSuggestionRefresh(options);
  const totalTags = tags.length;
  let totalSuggestions = 0;
  let processedTags = 0;
  onProgress?.({ processedTags, totalTags, suggestionsWritten: totalSuggestions });
  for (const tag of tags) {
    totalSuggestions += writeSuggestionsForTag(tag.tag_id, faces, threshold, libraryId);
    processedTags += 1;
    onProgress?.({ processedTags, totalTags, suggestionsWritten: totalSuggestions });
  }
  return { totalSuggestions, totalTags };
}

function prepareSuggestionRefresh(options: { threshold?: number; libraryId?: string }): {
  libraryId: string;
  threshold: number;
  tags: Array<{ tag_id: string }>;
  faces: CachedFace[];
} {
  const libraryId = options.libraryId ?? DEFAULT_LIBRARY_ID;
  const threshold =
    options.threshold ?? DEFAULT_FACE_DETECTION_SETTINGS.faceRecognitionSimilarityThreshold;
  const db = getDesktopDatabase();
  const tags = db
    .prepare(
      `SELECT id AS tag_id
       FROM media_tags
       WHERE library_id = ?
         AND tag_type = 'person'`,
    )
    .all(libraryId) as Array<{ tag_id: string }>;
  return { libraryId, threshold, tags, faces: loadUntaggedFaces(libraryId) };
}

function loadUntaggedFaces(libraryId: string): CachedFace[] {
  const db = getDesktopDatabase();
  const rows = db
    .prepare(
      `SELECT fi.id, fi.media_item_id, fi.embedding_json
       FROM media_face_instances fi
       INNER JOIN media_items mi ON mi.id = fi.media_item_id
       WHERE fi.library_id = ?
         AND fi.tag_id IS NULL
         AND fi.embedding_json IS NOT NULL
         AND (fi.embedding_status = 'ready' OR fi.embedding_status IS NULL)
         AND mi.deleted_at IS NULL
         AND mi.media_kind = 'image'
       LIMIT ?`,
    )
    .all(libraryId, MAX_FACES_PER_REFRESH) as Array<{
    id: string;
    media_item_id: string;
    embedding_json: string;
  }>;
  const faces: CachedFace[] = [];
  for (const row of rows) {
    const vector = parseEmbeddingVector(row.embedding_json);
    if (!vector) continue;
    faces.push({ faceId: row.id, mediaItemId: row.media_item_id, vector });
  }
  return faces;
}
