import { mergeMetadataV2, normalizeMetadata } from "@emk/media-metadata-core";
import { getDesktopDatabase } from "./client";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { syncFtsForMediaItem } from "./keyword-search";
import type { DesktopMediaItemMetadata } from "../../src/shared/ipc";
import { getMediaItemMetadataByPaths, upsertMediaItemFromFilePath } from "./media-item-metadata";
import { lookupActiveMediaItemBySourcePath } from "./media-item-path-lookup";

function parseAiMetadataJson(raw: string | null): unknown {
  if (!raw?.trim()) {
    return null;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** Also updates the copy of the rating in `ai_metadata` and the search index. Ends a pending review. */
export function storeStarRating(params: {
  id: string;
  aiMetadata: string | null;
  starRating: number;
  origin: "app" | "file";
  libraryId: string;
}): void {
  const { id, starRating, origin, libraryId } = params;
  const merged = normalizeMetadata(
    mergeMetadataV2(parseAiMetadataJson(params.aiMetadata), {
      file_data: {
        exif_xmp: {
          star_rating: starRating,
        },
      },
    }),
  );
  // Before the first rating in the app, the stored rating is the one of the file.
  getDesktopDatabase()
    .prepare(
      `UPDATE media_items
       SET star_rating = ?, star_rating_origin = ?, star_rating_review = NULL, ai_metadata = ?, updated_at = ?,
           file_star_rating = COALESCE(file_star_rating, star_rating, 0)
       WHERE id = ? AND library_id = ?`,
    )
    .run(starRating, origin, JSON.stringify(merged), new Date().toISOString(), id, libraryId);

  try {
    syncFtsForMediaItem(id, libraryId);
  } catch {
    // best-effort
  }
}

/**
 * Stores a rating that the user made in the app: updates `media_items.star_rating`, merges `embedded.star_rating` in `ai_metadata`, refreshes FTS.
 * Does not touch files on disk.
 */
export async function updateMediaItemStarRatingInDb(params: {
  sourcePath: string;
  starRating: number;
  libraryId?: string;
}): Promise<{ ok: true; metadata: DesktopMediaItemMetadata } | { ok: false; error: string }> {
  const libraryId = params.libraryId ?? DEFAULT_LIBRARY_ID;
  const starRating = params.starRating;
  if (!Number.isFinite(starRating) || starRating < 0 || starRating > 5 || !Number.isInteger(starRating)) {
    return { ok: false, error: "starRating must be an integer from 0 to 5." };
  }

  const trimmedPath = params.sourcePath.trim();
  if (!trimmedPath) {
    return { ok: false, error: "sourcePath is required." };
  }

  const db = getDesktopDatabase();
  let row = lookupActiveMediaItemBySourcePath(libraryId, trimmedPath, db);

  if (!row) {
    const upsert = await upsertMediaItemFromFilePath({ filePath: trimmedPath, libraryId });
    if (upsert.status === "failed") {
      return {
        ok: false,
        error: upsert.error ?? "Media item not found for path.",
      };
    }
    row = lookupActiveMediaItemBySourcePath(libraryId, trimmedPath, db);
  }

  if (!row) {
    return { ok: false, error: "Media item not found for path." };
  }

  const canonicalPath = row.sourcePath;
  storeStarRating({ id: row.id, aiMetadata: row.ai_metadata, starRating, origin: "app", libraryId });

  const byPath = getMediaItemMetadataByPaths([canonicalPath], libraryId);
  const metadata = byPath[canonicalPath];
  if (!metadata) {
    return { ok: false, error: "Failed to load metadata after update." };
  }
  return { ok: true, metadata };
}
