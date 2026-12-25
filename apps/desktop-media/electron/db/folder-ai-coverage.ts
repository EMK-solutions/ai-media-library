import path from "node:path";
import type {
  FolderAiCoverageReport,
  FolderAiPipelineCounts,
  FolderAiPipelineLabel,
  FolderAiSidebarRollup,
  FolderSummaryCardId,
  SpeechDetectedLanguageCount,
} from "../../src/shared/ipc";
import { IMAGE_EXTENSIONS, VIDEO_EXTENSIONS } from "../../src/shared/ipc";
import { getDesktopDatabase } from "./client";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { getFolderGeoCoverage } from "./folder-geo-coverage";
import { MULTIMODAL_EMBED_MODEL } from "../semantic-embeddings";
import { TEXT_EMBEDDING_MODEL_ID } from "../text-embedding/text-model-manifest";

export type { FolderAiCoverageReport } from "../../src/shared/ipc";

function escapeLikePattern(value: string): string {
  return value.replace(/[%_~]/g, "~$&");
}

function separatorForFolderPath(folderPath: string): string {
  if (folderPath.includes("\\")) return "\\";
  if (folderPath.includes("/")) return "/";
  return path.sep;
}

function buildImageFilePredicate(): string {
  const extClauses = [...IMAGE_EXTENSIONS].map((ext) => {
    const pat = `%${ext}`.replace(/'/g, "''");
    return `lower(mi.filename) LIKE '${pat}'`;
  });
  return `(mi.mime_type LIKE 'image/%' OR ${extClauses.join(" OR ")})`;
}

function buildVideoFilePredicate(): string {
  const extClauses = [...VIDEO_EXTENSIONS].map((ext) => {
    const pat = `%${ext}`.replace(/'/g, "''");
    return `lower(mi.filename) LIKE '${pat}'`;
  });
  return `(mi.media_kind = 'video' OR mi.mime_type LIKE 'video/%' OR ${extClauses.join(" OR ")})`;
}

// A later success clears a failure and a later failure clears a success. The dashboard and the folder tree
// must use the same conditions, or a folder is done in one and open in the other.
const PHOTO_DONE_SQL = `mi.photo_analysis_processed_at IS NOT NULL AND (mi.photo_analysis_failed_at IS NULL OR mi.photo_analysis_processed_at > mi.photo_analysis_failed_at)`;
const PHOTO_FAILED_SQL = `mi.photo_analysis_failed_at IS NOT NULL AND (mi.photo_analysis_processed_at IS NULL OR mi.photo_analysis_failed_at >= mi.photo_analysis_processed_at)`;
const FACE_DONE_SQL = `mi.face_detection_processed_at IS NOT NULL AND (mi.face_detection_failed_at IS NULL OR mi.face_detection_processed_at > mi.face_detection_failed_at)`;
const FACE_FAILED_SQL = `mi.face_detection_failed_at IS NOT NULL AND (mi.face_detection_processed_at IS NULL OR mi.face_detection_failed_at >= mi.face_detection_processed_at)`;

function pipelineLabel(done: number, total: number): FolderAiPipelineLabel {
  if (total === 0) return "empty";
  if (done === 0) return "not_done";
  if (done === total) return "done";
  return "partial";
}

function toPipelineCounts(
  done: number,
  failed: number,
  total: number,
  issueCount?: number,
  extras?: Pick<
    FolderAiPipelineCounts,
    | "imagesWithFacesCount"
    | "imagesWithTaggedFacesCount"
    | "imagesWithSuggestedFacesCount"
    | "videosWithoutVoiceCount"
    | "speechMissingSearchCount"
    | "languageCount"
    | "topLanguages"
  >,
): FolderAiPipelineCounts {
  const attempted = Math.min(done + failed, total);
  const allAttemptsFailed = total > 0 && done === 0 && attempted === total;
  return {
    doneCount: done,
    failedCount: failed,
    totalImages: total,
    label: allAttemptsFailed ? "not_done" : pipelineLabel(attempted, total),
    ...(typeof issueCount === "number" ? { issueCount } : {}),
    ...(extras ?? {}),
  };
}

/**
 * Same face-presence counts used for images: files with a detected face, a tagged face,
 * or an untagged face that has a stored person suggestion.
 */
function queryFacePresenceCounts(
  db: ReturnType<typeof getDesktopDatabase>,
  mediaPredicate: string,
  scope: {
    libraryId: string;
    likePattern: string;
    depthClause: string;
    folderPrefix: string;
    sep: string;
    recursive: boolean;
  },
): Pick<
  FolderAiPipelineCounts,
  "imagesWithFacesCount" | "imagesWithTaggedFacesCount" | "imagesWithSuggestedFacesCount"
> {
  const depthArgs = scope.recursive ? [] : [scope.folderPrefix, scope.sep];
  const presenceSql = `
    SELECT
      SUM(CASE WHEN fi.has_faces = 1 THEN 1 ELSE 0 END) AS with_faces,
      SUM(CASE WHEN fi.has_tagged_faces = 1 THEN 1 ELSE 0 END) AS with_tagged
    FROM media_items mi
    LEFT JOIN (
      SELECT
        media_item_id,
        1 AS has_faces,
        MAX(CASE WHEN tag_id IS NOT NULL THEN 1 ELSE 0 END) AS has_tagged_faces
      FROM media_face_instances
      WHERE library_id = ?
      GROUP BY media_item_id
    ) fi
      ON fi.media_item_id = mi.id
    WHERE mi.library_id = ?
      AND mi.deleted_at IS NULL
      AND ${mediaPredicate}
      AND mi.source_path LIKE ? ESCAPE '~'
      ${scope.depthClause}
  `;
  const presenceRow = db.prepare(presenceSql).get(
    scope.libraryId,
    scope.libraryId,
    scope.likePattern,
    ...depthArgs,
  ) as { with_faces: number | null; with_tagged: number | null };
  const suggestionSql = `
    SELECT COUNT(DISTINCT mi.id) AS with_suggested
    FROM media_items mi
    INNER JOIN media_item_person_suggestions ps
      ON ps.media_item_id = mi.id
     AND ps.library_id = mi.library_id
    INNER JOIN media_face_instances fi
      ON fi.id = ps.exemplar_face_instance_id
     AND fi.library_id = ps.library_id
     AND fi.media_item_id = ps.media_item_id
     AND fi.tag_id IS NULL
    WHERE mi.library_id = ?
      AND mi.deleted_at IS NULL
      AND ps.exemplar_face_instance_id IS NOT NULL
      AND ${mediaPredicate}
      AND mi.source_path LIKE ? ESCAPE '~'
      ${scope.depthClause}
  `;
  const suggestionRow = db.prepare(suggestionSql).get(
    scope.libraryId,
    scope.likePattern,
    ...depthArgs,
  ) as { with_suggested: number | null };
  return {
    imagesWithFacesCount: Number(presenceRow?.with_faces ?? 0),
    imagesWithTaggedFacesCount: Number(presenceRow?.with_tagged ?? 0),
    imagesWithSuggestedFacesCount: Number(suggestionRow?.with_suggested ?? 0),
  };
}

/**
 * Aggregates AI pipeline completion for image media_items under a folder.
 * Non-recursive: only files whose dirname equals folderPath (direct images only).
 */
export function getFolderAiCoverage(params: {
  folderPath: string;
  recursive: boolean;
  libraryId?: string;
  semanticModelVersion?: string;
  minRotationConfidenceThreshold?: number;
  includeVideosInFaceCoverage?: boolean;
  /** Dashboard speech card only. The face tab must not wait on this extra video scan. */
  includeSpeechLanguages?: boolean;
  /** When set, skip queries that do not feed these dashboard cards. */
  sections?: FolderSummaryCardId[];
}): FolderAiCoverageReport {
  const libraryId = params.libraryId ?? DEFAULT_LIBRARY_ID;
  const modelVersion = params.semanticModelVersion ?? MULTIMODAL_EMBED_MODEL;
  const minRotationConfidenceThreshold = Math.min(
    1,
    Math.max(0, params.minRotationConfidenceThreshold ?? 0.9),
  );
  const folderPath = params.folderPath?.trim();
  if (!folderPath) {
    return emptyReport("", params.recursive);
  }

  const sections = params.sections;
  const wants = (section: FolderSummaryCardId): boolean =>
    sections == null || sections.length === 0 || sections.includes(section);
  const wantsImageAggregate =
    wants("photo") || wants("face") || wants("semantic") || wants("rotation");

  if (!wantsImageAggregate) {
    const report = emptyReport(folderPath, params.recursive);
    if (wants("speech")) {
      report.speech = getFolderSpeechCoverage({
        folderPath,
        recursive: params.recursive,
        libraryId,
      });
    }
    if (wants("geo")) {
      report.geo = getFolderGeoCoverage({
        folderPath,
        recursive: params.recursive,
        libraryId,
      });
    }
    return report;
  }

  const sep = separatorForFolderPath(folderPath);
  const folderPrefix = folderPath.endsWith(sep) ? folderPath : `${folderPath}${sep}`;
  const likePattern = `${escapeLikePattern(folderPrefix)}%`;
  const imagePred = buildImageFilePredicate();

  const depthClause = params.recursive
    ? ""
    : `AND instr(substr(mi.source_path, length(?) + 1), ?) = 0`;

  // One LEFT JOIN on media_embeddings (unique per item+model+type) instead of two correlated EXISTS
  // subqueries — avoids repeated index lookups per row and matches the query planner’s hash/loop join.
  const sql = `
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN ${PHOTO_DONE_SQL} THEN 1 ELSE 0 END) AS photo_done,
      SUM(CASE WHEN ${FACE_DONE_SQL} THEN 1 ELSE 0 END) AS face_done,
      SUM(CASE WHEN me_img.embedding_status = 'ready' THEN 1 ELSE 0 END) AS semantic_done,
      SUM(CASE WHEN json_extract(mi.ai_metadata, '$.orientation_detection') IS NOT NULL
        AND (
          json_extract(mi.ai_metadata, '$.orientation_detection_error') IS NULL
          OR json_extract(mi.ai_metadata, '$.orientation_detection.processed_at') > json_extract(mi.ai_metadata, '$.orientation_detection_error.failed_at')
        )
        THEN 1 ELSE 0 END) AS rotation_done,
      SUM(CASE WHEN CAST(json_extract(mi.ai_metadata, '$.orientation_detection.correction_angle_clockwise') AS INTEGER) IN (90, 180, 270)
        AND CAST(json_extract(mi.ai_metadata, '$.orientation_detection.confidence') AS REAL) >= ?
        AND json_extract(mi.ai_metadata, '$.wrong_rotation_user_dismissed.dismissed_at') IS NULL
        AND json_extract(mi.ai_metadata, '$.orientation_detection.user_dismissed.dismissed_at') IS NULL
        AND (
          json_extract(mi.ai_metadata, '$.orientation_detection_error') IS NULL
          OR json_extract(mi.ai_metadata, '$.orientation_detection.processed_at') > json_extract(mi.ai_metadata, '$.orientation_detection_error.failed_at')
        )
        THEN 1 ELSE 0 END) AS rotation_wrong,
      SUM(CASE WHEN json_extract(mi.ai_metadata, '$.orientation_detection_error') IS NOT NULL
        AND (
          json_extract(mi.ai_metadata, '$.orientation_detection') IS NULL
          OR json_extract(mi.ai_metadata, '$.orientation_detection_error.failed_at') >= json_extract(mi.ai_metadata, '$.orientation_detection.processed_at')
        )
        THEN 1 ELSE 0 END) AS rotation_failed,
      SUM(CASE WHEN ${PHOTO_FAILED_SQL} THEN 1 ELSE 0 END) AS photo_failed,
      SUM(CASE WHEN ${FACE_FAILED_SQL} THEN 1 ELSE 0 END) AS face_failed,
      SUM(CASE WHEN me_img.embedding_status = 'failed' THEN 1 ELSE 0 END) AS semantic_failed,
      SUM(CASE WHEN fi.has_faces = 1 THEN 1 ELSE 0 END) AS face_images_with_faces,
      SUM(CASE WHEN fi.has_tagged_faces = 1 THEN 1 ELSE 0 END) AS face_images_with_tagged_faces
    FROM media_items mi
    LEFT JOIN media_embeddings me_img
      ON me_img.media_item_id = mi.id
      AND me_img.library_id = mi.library_id
      AND me_img.embedding_type = 'image'
      AND me_img.model_version = ?
    LEFT JOIN (
      SELECT
        media_item_id,
        1 AS has_faces,
        MAX(CASE WHEN tag_id IS NOT NULL THEN 1 ELSE 0 END) AS has_tagged_faces
      FROM media_face_instances
      WHERE library_id = ?
      GROUP BY media_item_id
    ) fi
      ON fi.media_item_id = mi.id
    WHERE mi.library_id = ?
      AND mi.deleted_at IS NULL
      AND ${imagePred}
      AND mi.source_path LIKE ? ESCAPE '~'
      ${depthClause}
  `;

  const db = getDesktopDatabase();
  const stmt = db.prepare(sql);
  const bindRecursive: unknown[] = [
    minRotationConfidenceThreshold,
    modelVersion,
    libraryId,
    libraryId,
    likePattern,
  ];
  if (!params.recursive) {
    bindRecursive.push(folderPrefix, sep);
  }

  const row = stmt.get(...bindRecursive) as {
    total: number | null;
    photo_done: number | null;
    face_done: number | null;
    semantic_done: number | null;
    rotation_done: number | null;
    rotation_wrong: number | null;
    rotation_failed: number | null;
    photo_failed: number | null;
    face_failed: number | null;
    semantic_failed: number | null;
    face_images_with_faces: number | null;
    face_images_with_tagged_faces: number | null;
  };

  const total = Number(row?.total ?? 0);
  const photoDone = Number(row?.photo_done ?? 0);
  const faceDone = Number(row?.face_done ?? 0);
  const semanticDone = Number(row?.semantic_done ?? 0);
  const rotationDone = Number(row?.rotation_done ?? 0);
  const rotationWrong = Number(row?.rotation_wrong ?? 0);
  const rotationFailed = Number(row?.rotation_failed ?? 0);
  const photoFailed = Number(row?.photo_failed ?? 0);
  const faceFailed = Number(row?.face_failed ?? 0);
  const semanticFailed = Number(row?.semantic_failed ?? 0);
  const faceImagesWithFaces = Number(row?.face_images_with_faces ?? 0);
  const faceImagesWithTaggedFaces = Number(row?.face_images_with_tagged_faces ?? 0);
  let faceImagesWithSuggestedFaces = 0;
  if (wants("face")) {
  const suggestionSql = `
    SELECT COUNT(DISTINCT mi.id) AS images_with_suggested_faces
    FROM media_items mi
    INNER JOIN media_item_person_suggestions ps
      ON ps.media_item_id = mi.id
     AND ps.library_id = mi.library_id
    INNER JOIN media_face_instances fi
      ON fi.id = ps.exemplar_face_instance_id
     AND fi.library_id = ps.library_id
     AND fi.media_item_id = ps.media_item_id
     AND fi.tag_id IS NULL
    WHERE mi.library_id = ?
      AND mi.deleted_at IS NULL
      AND ps.exemplar_face_instance_id IS NOT NULL
      AND ${imagePred}
      AND mi.source_path LIKE ? ESCAPE '~'
      ${depthClause}
  `;
  const suggestionArgs: unknown[] = [libraryId, likePattern];
  if (!params.recursive) suggestionArgs.push(folderPrefix, sep);
  const suggestionRow = db.prepare(suggestionSql).get(...suggestionArgs) as {
    images_with_suggested_faces: number | null;
  };
  faceImagesWithSuggestedFaces = Number(suggestionRow?.images_with_suggested_faces ?? 0);
  }

  const videosInScope = wants("face") && params.includeVideosInFaceCoverage === true;
  let videoFaceDone = 0;
  let videoFaceFailed = 0;
  let videoFaceTotal = 0;
  if (videosInScope) {
    const videoPred = buildVideoFilePredicate();
    const videoSql = `
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN ${FACE_DONE_SQL} THEN 1 ELSE 0 END) AS face_done,
        SUM(CASE WHEN ${FACE_FAILED_SQL} THEN 1 ELSE 0 END) AS face_failed
      FROM media_items mi
      WHERE mi.library_id = ?
        AND mi.deleted_at IS NULL
        AND ${videoPred}
        AND mi.source_path LIKE ? ESCAPE '~'
        ${depthClause}
    `;
    const videoArgs: unknown[] = [libraryId, likePattern];
    if (!params.recursive) {
      videoArgs.push(folderPrefix, sep);
    }
    const videoRow = db.prepare(videoSql).get(...videoArgs) as {
      total: number | null;
      face_done: number | null;
      face_failed: number | null;
    };
    videoFaceTotal = Number(videoRow?.total ?? 0);
    videoFaceDone = Number(videoRow?.face_done ?? 0);
    videoFaceFailed = Number(videoRow?.face_failed ?? 0);
  }
  const videoFaceExtras = videosInScope
    ? queryFacePresenceCounts(db, buildVideoFilePredicate(), {
        libraryId,
        likePattern,
        depthClause,
        folderPrefix,
        sep,
        recursive: params.recursive,
      })
    : undefined;

  const speechScope: SpeechCoverageScope = {
    libraryId,
    videoPred: buildVideoFilePredicate(),
    likePattern,
    depthClause,
    folderPrefix,
    sep,
    recursive: params.recursive,
  };
  const speechBase = wants("speech") ? querySpeechCoverage(db, speechScope) : null;
  const speech = speechBase == null
    ? emptySpeechCounts()
    : params.includeSpeechLanguages
      ? attachSpeechLanguages(db, speechScope, speechBase)
      : speechBase;

  const faceImageExtras = {
    imagesWithFacesCount: faceImagesWithFaces,
    imagesWithTaggedFacesCount: faceImagesWithTaggedFaces,
    imagesWithSuggestedFacesCount: faceImagesWithSuggestedFaces,
  };
  const faceImages = toPipelineCounts(faceDone, faceFailed, total, undefined, faceImageExtras);
  const faceVideos = videosInScope
    ? toPipelineCounts(videoFaceDone, videoFaceFailed, videoFaceTotal, undefined, videoFaceExtras)
    : toPipelineCounts(0, 0, 0);

  return {
    folderPath,
    recursive: params.recursive,
    totalImages: total,
    photo: toPipelineCounts(photoDone, photoFailed, total),
    face: toPipelineCounts(faceDone + videoFaceDone, faceFailed + videoFaceFailed, total + videoFaceTotal, undefined, faceImageExtras),
    faceKinds: {
      images: faceImages,
      videos: faceVideos,
      videosInScope,
    },
    semantic: toPipelineCounts(semanticDone, semanticFailed, total),
    rotation: toPipelineCounts(rotationDone, rotationFailed, total, rotationWrong),
    speech,
    geo: wants("geo")
      ? getFolderGeoCoverage({
          folderPath,
          recursive: params.recursive,
          libraryId,
        })
      : emptyReport(folderPath, params.recursive).geo,
  };
}

interface SpeechCoverageScope {
  libraryId: string;
  videoPred: string;
  likePattern: string;
  depthClause: string;
  folderPrefix: string;
  sep: string;
  recursive: boolean;
}

const SPEECH_SUCCESS_SQL = `mi.speech_analysis_processed_at IS NOT NULL AND (mi.speech_analysis_failed_at IS NULL OR mi.speech_analysis_processed_at > mi.speech_analysis_failed_at)`;

/** Successful transcript with voice. A stored language on a silent file stays out of this set. */
const SPEECH_WITH_VOICE_SQL = `${SPEECH_SUCCESS_SQL}
  AND NOT (
    json_extract(mi.ai_metadata, '$.speech_analysis.has_speech') = 0
    OR TRIM(COALESCE(json_extract(mi.ai_metadata, '$.speech_analysis.text'), '')) = ''
  )`;

function emptySpeechCounts(): FolderAiPipelineCounts {
  return toPipelineCounts(0, 0, 0, undefined, {
    videosWithoutVoiceCount: 0,
    speechMissingSearchCount: 0,
    languageCount: 0,
    topLanguages: [],
  });
}

/** Speech pipeline counts for one folder or tree. Does not scan image pipelines. */
export function getFolderSpeechCoverage(params: {
  folderPath: string;
  recursive: boolean;
  libraryId?: string;
}): FolderAiPipelineCounts {
  const scope = speechCoverageScope(params.folderPath, params.recursive, params.libraryId ?? DEFAULT_LIBRARY_ID);
  if (!scope) return emptySpeechCounts();
  const db = getDesktopDatabase();
  return attachSpeechLanguages(db, scope, querySpeechCoverage(db, scope));
}

function speechCoverageScope(folderPath: string, recursive: boolean, libraryId: string): SpeechCoverageScope | null {
  const trimmed = folderPath.trim();
  if (!trimmed) return null;
  const sep = separatorForFolderPath(trimmed);
  const folderPrefix = trimmed.endsWith(sep) ? trimmed : `${trimmed}${sep}`;
  return {
    libraryId,
    videoPred: buildVideoFilePredicate(),
    likePattern: `${escapeLikePattern(folderPrefix)}%`,
    depthClause: recursive ? "" : `AND instr(substr(mi.source_path, length(?) + 1), ?) = 0`,
    folderPrefix,
    sep,
    recursive,
  };
}

function querySpeechCoverage(
  db: ReturnType<typeof getDesktopDatabase>,
  scope: SpeechCoverageScope,
): FolderAiPipelineCounts {
  const sql = `
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN ${SPEECH_SUCCESS_SQL} THEN 1 ELSE 0 END) AS speech_done,
      SUM(CASE WHEN mi.speech_analysis_failed_at IS NOT NULL AND (mi.speech_analysis_processed_at IS NULL OR mi.speech_analysis_failed_at >= mi.speech_analysis_processed_at) THEN 1 ELSE 0 END) AS speech_failed,
      SUM(CASE WHEN ${SPEECH_SUCCESS_SQL}
        AND (
          json_extract(mi.ai_metadata, '$.speech_analysis.has_speech') = 0
          OR TRIM(COALESCE(json_extract(mi.ai_metadata, '$.speech_analysis.text'), '')) = ''
        )
        THEN 1 ELSE 0 END) AS speech_without_voice,
      SUM(CASE WHEN ${SPEECH_SUCCESS_SQL}
        AND json_extract(mi.ai_metadata, '$.speech_analysis.has_speech') = 1
        AND TRIM(COALESCE(json_extract(mi.ai_metadata, '$.speech_analysis.text'), '')) != ''
        AND NOT EXISTS (
          SELECT 1 FROM media_speech_chunks c
          WHERE c.media_item_id = mi.id
            AND c.library_id = mi.library_id
            AND c.model_version = ?
        )
        THEN 1 ELSE 0 END) AS speech_missing_search
    FROM media_items mi
    WHERE mi.library_id = ?
      AND mi.deleted_at IS NULL
      AND ${scope.videoPred}
      AND mi.source_path LIKE ? ESCAPE '~'
      ${scope.depthClause}
  `;
  const row = db.prepare(sql).get(TEXT_EMBEDDING_MODEL_ID, ...speechScopeArgs(scope)) as {
    total: number | null;
    speech_done: number | null;
    speech_failed: number | null;
    speech_without_voice: number | null;
    speech_missing_search: number | null;
  };
  return toPipelineCounts(
    Number(row?.speech_done ?? 0),
    Number(row?.speech_failed ?? 0),
    Number(row?.total ?? 0),
    undefined,
    {
      videosWithoutVoiceCount: Number(row?.speech_without_voice ?? 0),
      speechMissingSearchCount: Number(row?.speech_missing_search ?? 0),
      languageCount: 0,
      topLanguages: [],
    },
  );
}

function attachSpeechLanguages(
  db: ReturnType<typeof getDesktopDatabase>,
  scope: SpeechCoverageScope,
  speech: FolderAiPipelineCounts,
): FolderAiPipelineCounts {
  const languages = querySpeechLanguages(db, scope);
  return {
    ...speech,
    languageCount: languages.languageCount,
    topLanguages: languages.topLanguages,
  };
}

function querySpeechLanguages(
  db: ReturnType<typeof getDesktopDatabase>,
  scope: SpeechCoverageScope,
): { languageCount: number; topLanguages: SpeechDetectedLanguageCount[] } {
  const sql = `
    SELECT mi.speech_detected_language AS lang, COUNT(*) AS cnt
    FROM media_items mi
    WHERE mi.library_id = ?
      AND mi.deleted_at IS NULL
      AND ${scope.videoPred}
      AND mi.source_path LIKE ? ESCAPE '~'
      ${scope.depthClause}
      AND ${SPEECH_WITH_VOICE_SQL}
      AND mi.speech_detected_language IS NOT NULL
      AND TRIM(mi.speech_detected_language) != ''
    GROUP BY mi.speech_detected_language
    ORDER BY cnt DESC, lang ASC
  `;
  let rows: Array<{ lang: string | null; cnt: number | null }> = [];
  try {
    rows = db.prepare(sql).all(...speechScopeArgs(scope)) as Array<{ lang: string | null; cnt: number | null }>;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!message.includes("no such column")) throw error;
  }
  const topLanguages = rows.flatMap((row) => {
    const code = row.lang?.trim().toLowerCase() ?? "";
    if (!code) return [];
    return [{ code, count: Number(row.cnt ?? 0) }];
  });
  return { languageCount: topLanguages.length, topLanguages };
}

function speechScopeArgs(scope: SpeechCoverageScope): unknown[] {
  const args: unknown[] = [scope.libraryId, scope.likePattern];
  if (!scope.recursive) args.push(scope.folderPrefix, scope.sep);
  return args;
}

function emptyReport(folderPath: string, recursive: boolean): FolderAiCoverageReport {
  return {
    folderPath,
    recursive,
    totalImages: 0,
    photo: toPipelineCounts(0, 0, 0),
    face: toPipelineCounts(0, 0, 0),
    faceKinds: {
      images: toPipelineCounts(0, 0, 0),
      videos: toPipelineCounts(0, 0, 0),
      videosInScope: false,
    },
    semantic: toPipelineCounts(0, 0, 0),
    rotation: toPipelineCounts(0, 0, 0),
    speech: emptySpeechCounts(),
    geo: {
      images: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      videos: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
      locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
      pathLlmLocationDetails: {
        doneCount: 0,
        totalImages: 0,
        filesWithCountry: 0,
        filesWithArea: 0,
        filesWithCity: 0,
        label: "empty",
      },
    },
  };
}

/** Every file was tried. A failed file counts as tried, as on the dashboard. */
function isPipelineFinished(pipeline: FolderAiPipelineCounts): boolean {
  return pipeline.doneCount + pipeline.failedCount >= pipeline.totalImages;
}

/** `failed` only when no job has a single success. Some failed files leave a finished folder `all_done`. */
export function folderCoverageToSidebarRollup(coverage: FolderAiCoverageReport): FolderAiSidebarRollup {
  if (coverage.totalImages === 0 && coverage.face.totalImages === 0) return "empty";
  const { photo, face, semantic } = coverage;
  const pipelines = [photo, face, semantic];
  const open = pipelines.filter((pipeline) => !isPipelineFinished(pipeline));
  if (open.length === 0) {
    return pipelines.some((pipeline) => pipeline.doneCount > 0) ? "all_done" : "failed";
  }
  const othersSucceeded = face.doneCount > 0 || semantic.doneCount > 0;
  if (open.length === 1 && open[0] === photo && othersSucceeded) {
    return "photo_analysis_waiting";
  }
  return open.some((pipeline) => pipeline.label === "partial") ? "partial" : "not_done";
}

/**
 * Sidebar folder icons: **subtree rollup** (all catalogued images under each path), one batched query.
 * Toolbar mini-cards remain direct-only via {@link getFolderAiCoverage} — scopes differ by design.
 */
export function getFolderAiRollupsForPaths(
  folderPaths: string[],
  libraryId?: string,
  options?: { includeVideosInFaceCoverage?: boolean },
): Record<string, FolderAiSidebarRollup> {
  const resolvedLibraryId = libraryId ?? DEFAULT_LIBRARY_ID;
  const modelVersion = MULTIMODAL_EMBED_MODEL;
  const imagePred = buildImageFilePredicate();
  const includeVideosInFaceCoverage = options?.includeVideosInFaceCoverage === true;

  const trimmedPaths = folderPaths
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));

  if (trimmedPaths.length === 0) return {};

  const sep = separatorForFolderPath(trimmedPaths[0]);
  const db = getDesktopDatabase();

  const prefixes = trimmedPaths.map((p) => (p.endsWith(sep) ? p : `${p}${sep}`));

  const valuesRows = prefixes.map(
    (prefix, i) => `(${i}, '${escapeLikePattern(prefix).replace(/'/g, "''")}%')`,
  );

  const sql = `
    SELECT
      fp.column1 AS folder_idx,
      COUNT(*) AS total,
      SUM(CASE WHEN ${PHOTO_DONE_SQL} THEN 1 ELSE 0 END) AS photo_done,
      SUM(CASE WHEN ${PHOTO_FAILED_SQL} THEN 1 ELSE 0 END) AS photo_failed,
      SUM(CASE WHEN ${FACE_DONE_SQL} THEN 1 ELSE 0 END) AS face_done,
      SUM(CASE WHEN ${FACE_FAILED_SQL} THEN 1 ELSE 0 END) AS face_failed,
      SUM(CASE WHEN me_img.embedding_status = 'ready' THEN 1 ELSE 0 END) AS semantic_done,
      SUM(CASE WHEN me_img.embedding_status = 'failed' THEN 1 ELSE 0 END) AS semantic_failed
    FROM (VALUES ${valuesRows.join(", ")}) AS fp
    JOIN media_items mi
      ON mi.source_path LIKE fp.column2 ESCAPE '~'
    LEFT JOIN media_embeddings me_img
      ON me_img.media_item_id = mi.id
      AND me_img.library_id = mi.library_id
      AND me_img.embedding_type = 'image'
      AND me_img.model_version = ?
    WHERE mi.library_id = ?
      AND mi.deleted_at IS NULL
      AND ${imagePred}
    GROUP BY fp.column1
  `;

  const stmt = db.prepare(sql);
  const rows = stmt.all(modelVersion, resolvedLibraryId) as Array<{
    folder_idx: number;
    total: number | null;
    photo_done: number | null;
    photo_failed: number | null;
    face_done: number | null;
    face_failed: number | null;
    semantic_done: number | null;
    semantic_failed: number | null;
  }>;

  const videoFaceByIdx = new Map<number, { total: number; faceDone: number; faceFailed: number }>();
  if (includeVideosInFaceCoverage) {
    const videoPred = buildVideoFilePredicate();
    const videoSql = `
      SELECT
        fp.column1 AS folder_idx,
        COUNT(*) AS total,
        SUM(CASE WHEN ${FACE_DONE_SQL} THEN 1 ELSE 0 END) AS face_done,
        SUM(CASE WHEN ${FACE_FAILED_SQL} THEN 1 ELSE 0 END) AS face_failed
      FROM (VALUES ${valuesRows.join(", ")}) AS fp
      JOIN media_items mi
        ON mi.source_path LIKE fp.column2 ESCAPE '~'
      WHERE mi.library_id = ?
        AND mi.deleted_at IS NULL
        AND ${videoPred}
      GROUP BY fp.column1
    `;
    const videoRows = db.prepare(videoSql).all(resolvedLibraryId) as Array<{
      folder_idx: number;
      total: number | null;
      face_done: number | null;
      face_failed: number | null;
    }>;
    for (const videoRow of videoRows) {
      videoFaceByIdx.set(videoRow.folder_idx, {
        total: Number(videoRow.total ?? 0),
        faceDone: Number(videoRow.face_done ?? 0),
        faceFailed: Number(videoRow.face_failed ?? 0),
      });
    }
  }

  const out: Record<string, FolderAiSidebarRollup> = {};
  const rowByIdx = new Map(rows.map((r) => [r.folder_idx, r]));

  for (let i = 0; i < trimmedPaths.length; i++) {
    const row = rowByIdx.get(i);
    const total = Number(row?.total ?? 0);
    const photoDone = Number(row?.photo_done ?? 0);
    const photoFailed = Number(row?.photo_failed ?? 0);
    const faceDone = Number(row?.face_done ?? 0);
    const faceFailed = Number(row?.face_failed ?? 0);
    const semanticDone = Number(row?.semantic_done ?? 0);
    const semanticFailed = Number(row?.semantic_failed ?? 0);
    const videoFace = videoFaceByIdx.get(i);
    const faceTotal = total + (videoFace?.total ?? 0);
    const faceDoneTotal = faceDone + (videoFace?.faceDone ?? 0);
    const faceFailedTotal = faceFailed + (videoFace?.faceFailed ?? 0);

    const cov: FolderAiCoverageReport = {
      folderPath: trimmedPaths[i],
      recursive: true,
      totalImages: total,
      photo: toPipelineCounts(photoDone, photoFailed, total),
      face: toPipelineCounts(faceDoneTotal, faceFailedTotal, faceTotal),
      semantic: toPipelineCounts(semanticDone, semanticFailed, total),
      rotation: toPipelineCounts(0, 0, total),
      speech: emptySpeechCounts(),
      geo: {
        images: { total, withGpsCount: 0, withoutGpsCount: total, locationDetailsDoneCount: 0 },
        videos: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
        locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
        pathLlmLocationDetails: {
          doneCount: 0,
          totalImages: total,
          filesWithCountry: 0,
          filesWithArea: 0,
          filesWithCity: 0,
          label: "not_done",
        },
      },
    };
    out[trimmedPaths[i]] = folderCoverageToSidebarRollup(cov);
  }

  return out;
}
