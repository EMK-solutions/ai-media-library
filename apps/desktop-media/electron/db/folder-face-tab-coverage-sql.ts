import path from "node:path";
import { faceStreamCancelSql } from "./face-stream-cancel-sql";

const FACE_DONE =
  "mi.face_detection_processed_at IS NOT NULL AND (mi.face_detection_failed_at IS NULL OR mi.face_detection_processed_at > mi.face_detection_failed_at)";
const FACE_FAILED =
  "mi.face_detection_failed_at IS NOT NULL AND (mi.face_detection_processed_at IS NULL OR mi.face_detection_failed_at >= mi.face_detection_processed_at)";

export interface FolderFaceTabCoverageQuery {
  sql: string;
  args: unknown[];
}

function escapeLikePattern(value: string): string {
  return value.replace(/[%_~]/g, "~$&");
}

function separatorForFolderPath(folderPath: string): string {
  if (folderPath.includes("\\")) return "\\";
  if (folderPath.includes("/")) return "/";
  return path.sep;
}

function kindScan(kind: "image" | "video", depthClause: string, cancelSql: string): string {
  return `
    SELECT
      '${kind}' AS kind,
      COUNT(*) AS total,
      SUM(CASE WHEN ${FACE_DONE} THEN 1 ELSE 0 END) AS done_count,
      SUM(CASE WHEN ${FACE_FAILED} THEN 1 ELSE 0 END) AS failed_count
    FROM media_items mi
    WHERE mi.library_id = ?
      AND mi.deleted_at IS NULL
      AND mi.media_kind = '${kind}'
      AND mi.source_path LIKE ? ESCAPE '~'
      ${depthClause}
      ${cancelSql}`;
}

/**
 * Two index range scans (image, then video). No face-instance, speech, or geo work.
 * Returns null when the folder path is blank.
 */
export function buildFolderFaceTabCoverageQuery(params: {
  folderPath: string;
  recursive: boolean;
  libraryId: string;
  watchCancellation?: boolean;
}): FolderFaceTabCoverageQuery | null {
  const folderPath = params.folderPath.trim();
  if (!folderPath) return null;
  const sep = separatorForFolderPath(folderPath);
  const folderPrefix = folderPath.endsWith(sep) ? folderPath : `${folderPath}${sep}`;
  const likePattern = `${escapeLikePattern(folderPrefix)}%`;
  const depthClause = params.recursive ? "" : "AND instr(substr(mi.source_path, length(?) + 1), ?) = 0";
  const cancelSql = faceStreamCancelSql(params.watchCancellation);
  const sql = `${kindScan("image", depthClause, cancelSql)}
    UNION ALL
    ${kindScan("video", depthClause, cancelSql)}`;
  const args: unknown[] = [];
  for (let scan = 0; scan < 2; scan += 1) {
    args.push(params.libraryId, likePattern);
    if (!params.recursive) args.push(folderPrefix, sep);
  }
  return { sql, args };
}
