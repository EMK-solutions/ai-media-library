import type { FolderAiCoverageReport, FolderAiPipelineCounts, FolderAiPipelineLabel, FolderGeoCoverageReport } from "../../src/shared/ipc";
import { getDesktopDatabase } from "./client";
import { type FaceStatsSql } from "./face-stream-cancel-sql";
import { DEFAULT_LIBRARY_ID } from "./folder-analysis-status";
import { buildFolderFaceTabCoverageQuery } from "./folder-face-tab-coverage-sql";

const EMPTY_GEO: FolderGeoCoverageReport = {
  images: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
  videos: { total: 0, withGpsCount: 0, withoutGpsCount: 0, locationDetailsDoneCount: 0 },
  locationDetails: { doneCount: 0, totalWithGps: 0, label: "empty" },
};

interface KindCounts {
  total: number;
  done: number;
  failed: number;
}

interface KindRow {
  kind: string | null;
  total: number | null;
  done_count: number | null;
  failed_count: number | null;
}

function pipelineLabel(done: number, total: number): FolderAiPipelineLabel {
  if (total === 0) return "empty";
  if (done === 0) return "not_done";
  if (done === total) return "done";
  return "partial";
}

function toPipeline(done: number, failed: number, total: number): FolderAiPipelineCounts {
  const attempted = Math.min(done + failed, total);
  const allAttemptsFailed = total > 0 && done === 0 && attempted === total;
  return {
    doneCount: done,
    failedCount: failed,
    totalImages: total,
    label: allAttemptsFailed ? "not_done" : pipelineLabel(attempted, total),
  };
}

function emptyPipeline(): FolderAiPipelineCounts {
  return toPipeline(0, 0, 0);
}

function kindCounts(rows: KindRow[], kind: "image" | "video"): KindCounts {
  const row = rows.find((candidate) => candidate.kind === kind);
  return {
    total: Number(row?.total ?? 0),
    done: Number(row?.done_count ?? 0),
    failed: Number(row?.failed_count ?? 0),
  };
}

function statsDb(database: FaceStatsSql | undefined): FaceStatsSql {
  if (database) return database;
  return getDesktopDatabase() as unknown as FaceStatsSql;
}

/**
 * Face-tab media counts only: image and video totals plus face done/failed.
 * Speech, geo, rotation, and embeddings are left empty. `speech.totalImages` is the
 * video file count so the table can tell "no videos" from "video face detection is off".
 */
export function getFolderFaceTabCoverage(params: {
  folderPath: string;
  recursive: boolean;
  libraryId?: string;
  includeVideosInFaceCoverage?: boolean;
  watchCancellation?: boolean;
  database?: FaceStatsSql;
}): FolderAiCoverageReport {
  const folderPath = params.folderPath.trim();
  const videosInScope = params.includeVideosInFaceCoverage === true;
  const query = buildFolderFaceTabCoverageQuery({
    folderPath,
    recursive: params.recursive,
    libraryId: params.libraryId ?? DEFAULT_LIBRARY_ID,
    watchCancellation: params.watchCancellation,
  });
  if (!query) {
    return report("", params.recursive, videosInScope, { total: 0, done: 0, failed: 0 }, { total: 0, done: 0, failed: 0 });
  }
  const rows = statsDb(params.database).prepare(query.sql).all(...query.args) as KindRow[];
  return report(folderPath, params.recursive, videosInScope, kindCounts(rows, "image"), kindCounts(rows, "video"));
}

function report(
  folderPath: string,
  recursive: boolean,
  videosInScope: boolean,
  images: KindCounts,
  videos: KindCounts,
): FolderAiCoverageReport {
  const imagePipeline = toPipeline(images.done, images.failed, images.total);
  const videoPipeline = videosInScope ? toPipeline(videos.done, videos.failed, videos.total) : emptyPipeline();
  return {
    folderPath,
    recursive,
    totalImages: images.total,
    photo: emptyPipeline(),
    face: toPipeline(
      images.done + (videosInScope ? videos.done : 0),
      images.failed + (videosInScope ? videos.failed : 0),
      images.total + (videosInScope ? videos.total : 0),
    ),
    faceKinds: { images: imagePipeline, videos: videoPipeline, videosInScope },
    semantic: emptyPipeline(),
    rotation: emptyPipeline(),
    speech: { ...emptyPipeline(), totalImages: videos.total },
    geo: EMPTY_GEO,
  };
}
