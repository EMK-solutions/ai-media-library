/**
 * Copies whisper's file-level language out of `ai_metadata` for rows whose latest
 * speech run succeeded. Used once by the column migration, and safe to run again.
 */
export const SPEECH_DETECTED_LANGUAGE_BACKFILL_SQL = `
UPDATE media_items
SET speech_detected_language = lower(trim(json_extract(ai_metadata, '$.speech_analysis.language')))
WHERE speech_analysis_processed_at IS NOT NULL
  AND (
    speech_analysis_failed_at IS NULL
    OR speech_analysis_processed_at > speech_analysis_failed_at
  )
  AND json_extract(ai_metadata, '$.speech_analysis.language') IS NOT NULL
  AND trim(json_extract(ai_metadata, '$.speech_analysis.language')) != ''
`;
