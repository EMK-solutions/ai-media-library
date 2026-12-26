import path from "node:path";
import { IMAGE_EXTENSIONS, VIDEO_EXTENSIONS } from "../../src/shared/ipc";

/**
 * SQL conditions for the AI jobs of one file (`media_items mi`). The dashboard and the folder tree must use
 * the same ones, or a folder is done in one and open in the other.
 *
 * One exception: which files are photos for geo-location. The dashboard (`folder-geo-coverage.ts`) has its own
 * condition there, which also accepts `media_kind = 'image'`. The tree uses `IMAGE_FILE_SQL` for every job.
 */

function extensionClauses(extensions: Set<string>): string {
  return [...extensions].map((ext) => `lower(mi.filename) LIKE '%${ext.replace(/'/g, "''")}'`).join(" OR ");
}

export const IMAGE_FILE_SQL = `(mi.mime_type LIKE 'image/%' OR ${extensionClauses(IMAGE_EXTENSIONS)})`;
export const VIDEO_FILE_SQL = `(mi.media_kind = 'video' OR mi.mime_type LIKE 'video/%' OR ${extensionClauses(VIDEO_EXTENSIONS)})`;

// A later success clears a failure and a later failure clears a success.
function doneSql(processedAt: string, failedAt: string): string {
  return `${processedAt} IS NOT NULL AND (${failedAt} IS NULL OR ${processedAt} > ${failedAt})`;
}

function failedSql(processedAt: string, failedAt: string): string {
  return `${failedAt} IS NOT NULL AND (${processedAt} IS NULL OR ${failedAt} >= ${processedAt})`;
}

export const PHOTO_DONE_SQL = doneSql("mi.photo_analysis_processed_at", "mi.photo_analysis_failed_at");
export const PHOTO_FAILED_SQL = failedSql("mi.photo_analysis_processed_at", "mi.photo_analysis_failed_at");
export const FACE_DONE_SQL = doneSql("mi.face_detection_processed_at", "mi.face_detection_failed_at");
export const FACE_FAILED_SQL = failedSql("mi.face_detection_processed_at", "mi.face_detection_failed_at");
export const SPEECH_DONE_SQL = doneSql("mi.speech_analysis_processed_at", "mi.speech_analysis_failed_at");
export const SPEECH_FAILED_SQL = failedSql("mi.speech_analysis_processed_at", "mi.speech_analysis_failed_at");

/** Rotation is stored only in the JSON column, which is slow to read. Read it once per file, not once per folder. */
export const ROTATION_DONE_SQL = `json_extract(mi.ai_metadata, '$.orientation_detection') IS NOT NULL
  AND (
    json_extract(mi.ai_metadata, '$.orientation_detection_error') IS NULL
    OR json_extract(mi.ai_metadata, '$.orientation_detection.processed_at') > json_extract(mi.ai_metadata, '$.orientation_detection_error.failed_at')
  )`;
export const ROTATION_FAILED_SQL = `json_extract(mi.ai_metadata, '$.orientation_detection_error') IS NOT NULL
  AND (
    json_extract(mi.ai_metadata, '$.orientation_detection') IS NULL
    OR json_extract(mi.ai_metadata, '$.orientation_detection_error.failed_at') >= json_extract(mi.ai_metadata, '$.orientation_detection.processed_at')
  )`;

export const HAS_GPS_SQL = "mi.latitude IS NOT NULL AND mi.longitude IS NOT NULL";
/** A place that was looked up from the GPS position, not taken from the file path. */
export const GPS_PLACE_SQL =
  "mi.location_source = 'gps' AND (NULLIF(TRIM(COALESCE(mi.country, '')), '') IS NOT NULL OR NULLIF(TRIM(COALESCE(mi.city, '')), '') IS NOT NULL OR NULLIF(TRIM(COALESCE(mi.location_area, '')), '') IS NOT NULL OR NULLIF(TRIM(COALESCE(mi.location_place, '')), '') IS NOT NULL OR NULLIF(TRIM(COALESCE(mi.location_name, '')), '') IS NOT NULL)";

/** For `LIKE … ESCAPE '~'`. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[%_~]/g, "~$&");
}

export function separatorForFolderPath(folderPath: string): string {
  if (folderPath.includes("\\")) return "\\";
  if (folderPath.includes("/")) return "/";
  return path.sep;
}
