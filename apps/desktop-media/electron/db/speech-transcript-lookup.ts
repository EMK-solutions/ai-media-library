import { normalizeMetadata } from "@emk/media-metadata-core";
import { getDesktopDatabase } from "./client";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import type { SemanticSearchRow } from "./semantic-search";

export interface SpeechTranscriptRow extends SemanticSearchRow {
  transcript: string;
}

/** Loads spoken text for keyword hits so caption-only photos stay out of speech ranking. */
export function loadSpeechTranscripts(
  mediaItemIds: string[],
  libraryId = DEFAULT_LIBRARY_ID,
): SpeechTranscriptRow[] {
  if (mediaItemIds.length === 0) return [];
  const db = getDesktopDatabase();
  const placeholders = mediaItemIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT id, source_path, filename, city, country, people_detected, age_min, age_max, ai_metadata, media_kind
       FROM media_items
       WHERE library_id = ? AND deleted_at IS NULL AND id IN (${placeholders})`,
    )
    .all(libraryId, ...mediaItemIds) as Array<{
    id: string;
    source_path: string;
    filename: string;
    city: string | null;
    country: string | null;
    people_detected: number | null;
    age_min: number | null;
    age_max: number | null;
    ai_metadata: string | null;
    media_kind: string | null;
  }>;
  const found: SpeechTranscriptRow[] = [];
  for (const row of rows) {
    if (row.media_kind !== "video") continue;
    let parsed: unknown = null;
    try {
      parsed = row.ai_metadata ? JSON.parse(row.ai_metadata) : null;
    } catch {
      parsed = null;
    }
    const speech = normalizeMetadata(parsed).speech_analysis;
    const text = typeof speech?.text === "string" ? speech.text.trim() : "";
    const summary = typeof speech?.summary === "string" ? speech.summary.trim() : "";
    const transcript = [text, summary].filter((part) => part.length > 0).join("\n");
    if (transcript.length === 0) continue;
    found.push({
      mediaItemId: row.id,
      path: row.source_path,
      name: row.filename,
      score: 0,
      city: row.city,
      country: row.country,
      peopleDetected: row.people_detected,
      ageMin: row.age_min,
      ageMax: row.age_max,
      transcript,
    });
  }
  return found;
}
