import type { FolderStatusJobId, FolderStatusProgress, JobProgress } from "../../src/shared/folder-status";
import { MULTIMODAL_EMBED_MODEL } from "../semantic-embeddings";
import { getDesktopDatabase } from "./client";
import {
  escapeLikePattern,
  FACE_DONE_SQL,
  FACE_FAILED_SQL,
  GPS_PLACE_SQL,
  HAS_GPS_SQL,
  IMAGE_FILE_SQL,
  PHOTO_DONE_SQL,
  PHOTO_FAILED_SQL,
  ROTATION_DONE_SQL,
  ROTATION_FAILED_SQL,
  separatorForFolderPath,
  SPEECH_DONE_SQL,
  SPEECH_FAILED_SQL,
  VIDEO_FILE_SQL,
} from "./folder-ai-job-sql";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";

/** Jobs that are plain columns. Rotation is not one of them, see `queryRotationProgress`. */
type ColumnJobId = Exclude<FolderStatusJobId, "rotation">;

interface JobSql {
  done: string;
  /** Null: the job has no failed state. */
  failed: string | null;
  /** Null: the job applies to every file of the query. */
  total: string | null;
}

const JOB_SQL: Record<ColumnJobId, JobSql> = {
  semantic: {
    done: "me_img.embedding_status = 'ready'",
    failed: "me_img.embedding_status = 'failed'",
    total: null,
  },
  face: { done: FACE_DONE_SQL, failed: FACE_FAILED_SQL, total: null },
  photo: { done: PHOTO_DONE_SQL, failed: PHOTO_FAILED_SQL, total: null },
  speech: { done: SPEECH_DONE_SQL, failed: SPEECH_FAILED_SQL, total: null },
  geo: { done: `${HAS_GPS_SQL} AND ${GPS_PLACE_SQL}`, failed: null, total: HAS_GPS_SQL },
};

type CountRow = { folder_idx: number } & Record<string, number | null>;

interface QueryScope {
  /** `(index, pattern)` rows, one for each asked folder. */
  folderValues: string;
  libraryId: string;
}

function countSql(condition: string | null, alias: string): string {
  if (condition === null) return "";
  return `, SUM(CASE WHEN ${condition} THEN 1 ELSE 0 END) AS ${alias}`;
}

function jobColumns(jobs: readonly ColumnJobId[]): string {
  return jobs
    .map((job) => {
      const { done, failed, total } = JOB_SQL[job];
      return countSql(done, `${job}_done`) + countSql(failed, `${job}_failed`) + countSql(total, `${job}_total`);
    })
    .join("");
}

function progressFromRow(row: CountRow, job: ColumnJobId): JobProgress {
  return {
    done: Number(row[`${job}_done`] ?? 0),
    failed: Number(row[`${job}_failed`] ?? 0),
    total: Number((JOB_SQL[job].total === null ? row.total : row[`${job}_total`]) ?? 0),
  };
}

function runQuery(sql: string, args: string[]): CountRow[] {
  return getDesktopDatabase().prepare(sql).all(...args) as CountRow[];
}

function queryPhotoProgress(scope: QueryScope, jobs: readonly ColumnJobId[]): CountRow[] {
  const withSearch = jobs.includes("semantic");
  const searchJoin = `
    LEFT JOIN media_embeddings me_img
      ON me_img.media_item_id = mi.id
      AND me_img.library_id = mi.library_id
      AND me_img.embedding_type = 'image'
      AND me_img.model_version = ?`;
  const sql = `
    SELECT fp.column1 AS folder_idx, COUNT(*) AS total${jobColumns(jobs)}
    FROM (VALUES ${scope.folderValues}) AS fp
    JOIN media_items mi ON mi.source_path LIKE fp.column2 ESCAPE '~'
    ${withSearch ? searchJoin : ""}
    WHERE mi.library_id = ? AND mi.deleted_at IS NULL AND ${IMAGE_FILE_SQL}
    GROUP BY fp.column1`;
  return runQuery(sql, withSearch ? [MULTIMODAL_EMBED_MODEL, scope.libraryId] : [scope.libraryId]);
}

function queryVideoProgress(scope: QueryScope, jobs: readonly ColumnJobId[]): CountRow[] {
  const sql = `
    SELECT fp.column1 AS folder_idx, COUNT(*) AS total${jobColumns(jobs)}
    FROM (VALUES ${scope.folderValues}) AS fp
    JOIN media_items mi ON mi.source_path LIKE fp.column2 ESCAPE '~'
    WHERE mi.library_id = ? AND mi.deleted_at IS NULL AND ${VIDEO_FILE_SQL}
    GROUP BY fp.column1`;
  return runQuery(sql, [scope.libraryId]);
}

/**
 * Its own query, because rotation is stored in a JSON column. The conditions run once per file before the files
 * are matched with the folders. As columns of the photo query they run for every folder and take seconds.
 * A file with broken JSON is open. Without `json_valid` it would fail the query, and with it all other jobs.
 */
function queryRotationProgress(scope: QueryScope): CountRow[] {
  const sql = `
    WITH rotation AS MATERIALIZED (
      SELECT mi.source_path,
        CASE WHEN NOT json_valid(mi.ai_metadata) THEN 0 WHEN ${ROTATION_DONE_SQL} THEN 1 ELSE 0 END AS done,
        CASE WHEN NOT json_valid(mi.ai_metadata) THEN 0 WHEN ${ROTATION_FAILED_SQL} THEN 1 ELSE 0 END AS failed
      FROM media_items mi
      WHERE mi.library_id = ? AND mi.deleted_at IS NULL AND ${IMAGE_FILE_SQL}
    )
    SELECT fp.column1 AS folder_idx, COUNT(*) AS total, SUM(rotation.done) AS done, SUM(rotation.failed) AS failed
    FROM (VALUES ${scope.folderValues}) AS fp
    JOIN rotation ON rotation.source_path LIKE fp.column2 ESCAPE '~'
    GROUP BY fp.column1`;
  return runQuery(sql, [scope.libraryId]);
}

function likePatternForFolder(folderPath: string): string {
  const separator = separatorForFolderPath(folderPath);
  const prefix = folderPath.endsWith(separator) ? folderPath : `${folderPath}${separator}`;
  return `${escapeLikePattern(prefix)}%`;
}

/**
 * Counts of the asked jobs for each folder with its subfolders, by the same rules as `getFolderAiCoverage`.
 * Every folder has an entry for each asked job, with zeros when it has no files. The keys are the paths as asked.
 */
export function getFolderStatusProgress(
  folderPaths: string[],
  jobs: readonly FolderStatusJobId[],
  options?: { libraryId?: string; includeVideosInFaceCoverage?: boolean },
): Record<string, FolderStatusProgress> {
  const folders = folderPaths.filter((folderPath) => folderPath.trim());
  if (folders.length === 0 || jobs.length === 0) return {};

  const scope: QueryScope = {
    folderValues: folders
      .map((folder, index) => `(${index}, '${likePatternForFolder(folder.trim()).replace(/'/g, "''")}')`)
      .join(", "),
    libraryId: options?.libraryId ?? DEFAULT_LIBRARY_ID,
  };
  const progressByIndex = folders.map((): FolderStatusProgress =>
    Object.fromEntries(jobs.map((job) => [job, { done: 0, failed: 0, total: 0 }])),
  );
  const add = (folderIndex: number, job: FolderStatusJobId, more: JobProgress): void => {
    const sum = progressByIndex[folderIndex]?.[job];
    if (!sum) return;
    sum.done += more.done;
    sum.failed += more.failed;
    sum.total += more.total;
  };

  const facesInVideos = options?.includeVideosInFaceCoverage === true;
  const photoJobs = jobs.filter((job): job is ColumnJobId => job !== "rotation" && job !== "speech");
  const videoJobs = jobs.filter(
    (job): job is ColumnJobId => job === "speech" || job === "geo" || (job === "face" && facesInVideos),
  );
  if (photoJobs.length > 0) {
    for (const row of queryPhotoProgress(scope, photoJobs)) {
      for (const job of photoJobs) add(row.folder_idx, job, progressFromRow(row, job));
    }
  }
  if (videoJobs.length > 0) {
    for (const row of queryVideoProgress(scope, videoJobs)) {
      for (const job of videoJobs) add(row.folder_idx, job, progressFromRow(row, job));
    }
  }
  if (jobs.includes("rotation")) {
    for (const row of queryRotationProgress(scope)) {
      add(row.folder_idx, "rotation", {
        done: Number(row.done ?? 0),
        failed: Number(row.failed ?? 0),
        total: Number(row.total ?? 0),
      });
    }
  }
  return Object.fromEntries(folders.map((folder, index) => [folder, progressByIndex[index]]));
}
