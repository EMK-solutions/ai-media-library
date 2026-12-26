import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_FOLDER_STATUS_JOBS,
  FOLDER_STATUS_JOBS,
  folderStatusProgressFromCoverage,
  folderWorkStatus,
  type FolderStatusJobId,
  type FolderStatusProgress,
  type JobWorkStatus,
} from "../../src/shared/folder-status";
import { MULTIMODAL_EMBED_MODEL } from "../semantic-embeddings";
import { getFolderAiCoverage } from "./folder-ai-coverage";
import { getFolderStatusProgress } from "./folder-status-progress";

interface TestDatabase {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...args: unknown[]): unknown;
    get(...args: unknown[]): unknown;
    all(...args: unknown[]): unknown[];
  };
  close(): void;
}

// The SQLite of Node itself, so these tests also run when better-sqlite3 is built for Electron.
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
  DatabaseSync: new (file: string) => TestDatabase;
};

const LIBRARY_ID = "local-default";
const FOLDER = "C:\\Photos\\Trip";
const EARLY = "2026-01-01T00:00:00.000Z";
const LATE = "2026-01-02T00:00:00.000Z";

let database: TestDatabase;
let queries: string[] = [];

vi.mock("./client", () => ({
  getDesktopDatabase: () => ({
    prepare: (sql: string) => {
      queries.push(sql);
      return database.prepare(sql);
    },
  }),
}));

type JobResult = "done" | "failed" | "open" | "failedAgain" | "repaired";
type SearchResult = "ready" | "failed" | "open";
type Place = "none" | "gps" | "path";

/** `failedAgain`: a success and a later failure. `repaired`: a failure and a later success. */
const JOB_TIMES: Record<JobResult, { processedAt: string | null; failedAt: string | null }> = {
  done: { processedAt: EARLY, failedAt: null },
  failed: { processedAt: null, failedAt: EARLY },
  open: { processedAt: null, failedAt: null },
  failedAgain: { processedAt: EARLY, failedAt: LATE },
  repaired: { processedAt: LATE, failedAt: EARLY },
};

interface TestFile {
  face?: JobResult;
  photo?: JobResult;
  search?: SearchResult;
  rotation?: JobResult;
  speech?: JobResult;
  /** False: a transcript without a single word. */
  spoken?: boolean;
  brokenMetadata?: boolean;
  /** Where the place comes from. Undefined: the file has no GPS position. */
  gps?: Place;
  video?: boolean;
  folder?: string;
  deleted?: boolean;
}

let nextId = 0;

function insertInto(table: string, values: Record<string, string | number | null>): void {
  const columns = Object.keys(values);
  database
    .prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
    .run(...Object.values(values));
}

function aiMetadata(file: TestFile): string | null {
  const metadata: Record<string, unknown> = {};
  const rotation = JOB_TIMES[file.rotation ?? "open"];
  if (rotation.processedAt) metadata.orientation_detection = { processed_at: rotation.processedAt };
  if (rotation.failedAt) metadata.orientation_detection_error = { failed_at: rotation.failedAt };
  if (JOB_TIMES[file.speech ?? "open"].processedAt) {
    const spoken = file.spoken !== false;
    metadata.speech_analysis = { has_speech: spoken ? 1 : 0, text: spoken ? "Hello" : "" };
  }
  if (file.gps === "path") metadata.locations_by_source = { path_llm: { source: "path_llm", country: "Austria" } };
  return Object.keys(metadata).length > 0 ? JSON.stringify(metadata) : null;
}

function addFile(file: TestFile): void {
  nextId += 1;
  const id = `item-${nextId}`;
  const filename = file.video ? `${id}.mp4` : `${id}.jpg`;
  const folder = file.folder ?? FOLDER;
  const photo = JOB_TIMES[file.photo ?? "open"];
  const face = JOB_TIMES[file.face ?? "open"];
  const speech = JOB_TIMES[file.speech ?? "open"];
  const hasPlace = file.gps === "gps" || file.gps === "path";
  insertInto("media_items", {
    id,
    library_id: LIBRARY_ID,
    source_path: `${folder}${folder.includes("\\") ? "\\" : "/"}${filename}`,
    filename,
    media_kind: file.video ? "video" : "image",
    deleted_at: file.deleted ? EARLY : null,
    photo_analysis_processed_at: photo.processedAt,
    photo_analysis_failed_at: photo.failedAt,
    face_detection_processed_at: face.processedAt,
    face_detection_failed_at: face.failedAt,
    speech_analysis_processed_at: speech.processedAt,
    speech_analysis_failed_at: speech.failedAt,
    latitude: file.gps ? 48.2 : null,
    longitude: file.gps ? 16.4 : null,
    location_source: hasPlace ? (file.gps ?? null) : null,
    country: hasPlace ? "Austria" : null,
    ai_metadata: file.brokenMetadata ? '{"orientation_detection":' : aiMetadata(file),
  });
  if (file.search && file.search !== "open") {
    insertInto("media_embeddings", {
      media_item_id: id,
      library_id: LIBRARY_ID,
      embedding_type: "image",
      model_version: MULTIMODAL_EMBED_MODEL,
      embedding_status: file.search,
    });
  }
}

/** The counts of the tree. Also checks that the dashboard has the same counts and the same status. */
function progressLikeDashboard(
  folder = FOLDER,
  jobs: readonly FolderStatusJobId[] = FOLDER_STATUS_JOBS,
  includeVideosInFaceCoverage = false,
): FolderStatusProgress {
  const progress = getFolderStatusProgress([folder], jobs, { includeVideosInFaceCoverage })[folder];
  const dashboard = folderStatusProgressFromCoverage(
    getFolderAiCoverage({ folderPath: folder, recursive: true, includeVideosInFaceCoverage }),
  );
  expect(progress).toEqual(Object.fromEntries(jobs.map((job) => [job, dashboard[job]])));
  expect(folderWorkStatus(progress, jobs)).toBe(folderWorkStatus(dashboard, jobs));
  return progress;
}

function defaultStatus(includeVideos = false): JobWorkStatus | null {
  return folderWorkStatus(
    progressLikeDashboard(FOLDER, DEFAULT_FOLDER_STATUS_JOBS, includeVideos),
    DEFAULT_FOLDER_STATUS_JOBS,
  );
}

beforeEach(() => {
  database = new DatabaseSync(":memory:");
  database.exec(`
    CREATE TABLE media_items (
      id TEXT PRIMARY KEY, library_id TEXT, source_path TEXT, filename TEXT, media_kind TEXT, mime_type TEXT,
      deleted_at TEXT, photo_analysis_processed_at TEXT, photo_analysis_failed_at TEXT,
      face_detection_processed_at TEXT, face_detection_failed_at TEXT,
      speech_analysis_processed_at TEXT, speech_analysis_failed_at TEXT, speech_detected_language TEXT,
      latitude REAL, longitude REAL, location_source TEXT, country TEXT, city TEXT, location_area TEXT,
      location_place TEXT, location_name TEXT, ai_metadata TEXT
    );
    CREATE TABLE media_embeddings (
      media_item_id TEXT, library_id TEXT, embedding_type TEXT, model_version TEXT, embedding_status TEXT
    );
    CREATE TABLE media_face_instances (id TEXT, media_item_id TEXT, library_id TEXT, tag_id TEXT);
    CREATE TABLE media_item_person_suggestions (media_item_id TEXT, library_id TEXT, exemplar_face_instance_id TEXT);
    CREATE TABLE media_speech_chunks (media_item_id TEXT, library_id TEXT, model_version TEXT);
  `);
  queries = [];
});

afterEach(() => database.close());

const done = { face: "done", photo: "done", search: "ready" } as const;
const failed = { face: "failed", photo: "failed", search: "failed" } as const;

describe("getFolderStatusProgress counts like the dashboard", () => {
  it.each<[string, TestFile[], JobWorkStatus]>([
    ["everything succeeded", [done, done], "done"],
    ["one file failed in face detection", [done, { ...done, face: "failed" }], "done"],
    ["one file failed in AI search", [done, { ...done, search: "failed" }], "done"],
    ["one file failed in image analysis", [done, { ...done, photo: "failed" }], "done"],
    ["one job failed for every file", [{ ...done, face: "failed" }, { ...done, face: "failed" }], "done"],
    ["every job failed for every file", [failed, failed], "failed"],
    ["everything failed but one file is new", [failed, { face: "open" }], "inProgress"],
    ["a later failure replaces the success", [{ face: "failedAgain", photo: "failedAgain", search: "failed" }], "failed"],
    ["a later success replaces the failure", [{ face: "repaired", photo: "repaired", search: "ready" }], "done"],
    ["a failed file and an open one", [{ ...done, search: "failed" }, { ...done, search: "open" }], "inProgress"],
    ["only image analysis is open", [{ ...done, search: "failed", photo: "open" }, { ...done, photo: "open" }], "inProgress"],
    ["image analysis failed for one file and is open for another", [{ ...done, photo: "failed" }, { ...done, photo: "open" }], "inProgress"],
    ["nothing was started", [{ face: "open" }, { face: "open" }], "notStarted"],
    ["the folder has no files", [], "empty"],
  ])("%s", (_name, files, expected) => {
    for (const file of files) addFile(file);
    expect(defaultStatus()).toBe(expected);
  });

  it("counts faces in videos only when videos are part of it", () => {
    addFile(done);
    addFile({ face: "failed", video: true });
    expect(defaultStatus(true)).toBe("done");
    addFile({ face: "open", video: true });
    expect(defaultStatus(true)).toBe("inProgress");
    expect(defaultStatus(false)).toBe("done");
  });

  it("is failed for a folder of videos that all failed", () => {
    addFile({ face: "failed", video: true });
    expect(defaultStatus(true)).toBe("failed");
    expect(defaultStatus(false)).toBe("empty");
  });

  it.each<[string, TestFile[], { done: number; failed: number; total: number }]>([
    ["done", [{ rotation: "done" }], { done: 1, failed: 0, total: 1 }],
    ["failed", [{ rotation: "failed" }], { done: 0, failed: 1, total: 1 }],
    ["a failure after a success", [{ rotation: "failedAgain" }], { done: 0, failed: 1, total: 1 }],
    ["a success after a failure", [{ rotation: "repaired" }], { done: 1, failed: 0, total: 1 }],
    ["no metadata, and a video", [{}, { video: true }], { done: 0, failed: 0, total: 1 }],
  ])("rotation: %s", (_name, files, expected) => {
    for (const file of files) addFile(file);
    expect(progressLikeDashboard().rotation).toEqual(expected);
  });

  it.each<[string, TestFile[], { done: number; failed: number; total: number }]>([
    ["done, without a search index", [{ video: true, speech: "done" }], { done: 1, failed: 0, total: 1 }],
    ["failed", [{ video: true, speech: "failed" }], { done: 0, failed: 1, total: 1 }],
    ["a silent video", [{ video: true, speech: "done", spoken: false }], { done: 1, failed: 0, total: 1 }],
    ["open", [{ video: true }], { done: 0, failed: 0, total: 1 }],
    ["a folder without videos", [done], { done: 0, failed: 0, total: 0 }],
  ])("speech: %s", (_name, files, expected) => {
    for (const file of files) addFile(file);
    expect(progressLikeDashboard().speech).toEqual(expected);
  });

  it.each<[string, TestFile[], { done: number; failed: number; total: number }]>([
    ["GPS without a place", [{ gps: "none" }], { done: 0, failed: 0, total: 1 }],
    ["a place from GPS", [{ gps: "gps" }], { done: 1, failed: 0, total: 1 }],
    ["a place from the file path only", [{ gps: "path" }], { done: 0, failed: 0, total: 1 }],
    ["a video with GPS", [{ gps: "gps" }, { gps: "none", video: true }], { done: 1, failed: 0, total: 2 }],
    ["no GPS at all", [{}, { video: true }], { done: 0, failed: 0, total: 0 }],
  ])("geo-location: %s", (_name, files, expected) => {
    for (const file of files) addFile(file);
    expect(progressLikeDashboard().geo).toEqual(expected);
  });
});

describe("getFolderStatusProgress folders and jobs", () => {
  it("answers for several folders, with subfolders and without deleted files", () => {
    addFile({ ...failed, folder: `${FOLDER}\\Day 1` });
    addFile({ ...done, rotation: "done", folder: `${FOLDER}\\Day 2` });
    addFile({ folder: `${FOLDER}\\Day 2`, deleted: true });
    const folders = [FOLDER, `${FOLDER}\\Day 1`, `${FOLDER}\\Day 2`];
    const progress = getFolderStatusProgress(folders, FOLDER_STATUS_JOBS);
    expect(folders.map((folder) => folderWorkStatus(progress[folder], DEFAULT_FOLDER_STATUS_JOBS))).toEqual([
      "done",
      "failed",
      "done",
    ]);
    expect(folders.map((folder) => progress[folder]?.rotation)).toEqual([
      { done: 1, failed: 0, total: 2 },
      { done: 0, failed: 0, total: 1 },
      { done: 1, failed: 0, total: 1 },
    ]);
    for (const folder of folders) progressLikeDashboard(folder);
  });

  it.each(["C:\\Photos\\100% done", "C:\\Photos\\a_b", "C:\\Photos\\a~b", "C:\\Photos\\Anna's trip", "/home/photos/Trip"])(
    "matches only the folder %s",
    (folder) => {
      addFile({ ...done, rotation: "done", folder });
      addFile({ ...done, folder: folder.replace(/[%_~']|Trip/, "x") });
      expect(progressLikeDashboard(folder)).toMatchObject({
        photo: { done: 1, failed: 0, total: 1 },
        rotation: { done: 1, failed: 0, total: 1 },
      });
    },
  );

  it("counts a file with broken metadata as open for rotation and keeps the other counts", () => {
    addFile({ ...done, rotation: "done" });
    addFile({ ...done, rotation: "failed" });
    addFile({ ...done, brokenMetadata: true });
    expect(getFolderStatusProgress([FOLDER], ["photo", "rotation"])[FOLDER]).toEqual({
      photo: { done: 3, failed: 0, total: 3 },
      rotation: { done: 1, failed: 1, total: 3 },
    });
  });

  it("uses the paths as they were asked for as keys", () => {
    addFile(done);
    const asked = ` ${FOLDER} `;
    const progress = getFolderStatusProgress([asked, FOLDER], ["photo"]);
    expect(Object.keys(progress)).toEqual([asked, FOLDER]);
    expect(progress[asked]).toEqual({ photo: { done: 1, failed: 0, total: 1 } });
  });

  it("answers only for the asked jobs, with zeros for a folder without files", () => {
    const zeros = { done: 0, failed: 0, total: 0 };
    expect(getFolderStatusProgress([FOLDER], ["rotation", "speech", "geo"])).toEqual({
      [FOLDER]: { rotation: zeros, speech: zeros, geo: zeros },
    });
  });

  it.each<[string, readonly FolderStatusJobId[], number]>([
    ["only speech", ["speech"], 1],
    ["only AI search", ["semantic"], 1],
    ["only rotation", ["rotation"], 1],
    ["the default with videos", DEFAULT_FOLDER_STATUS_JOBS, 2],
    ["all jobs", FOLDER_STATUS_JOBS, 3],
    ["no jobs", [], 0],
  ])("%s runs only the needed queries", (_name, jobs, expected) => {
    const result = getFolderStatusProgress([FOLDER], jobs, { includeVideosInFaceCoverage: true });
    expect(queries).toHaveLength(expected);
    expect(queries.some((sql) => sql.includes("media_embeddings"))).toBe(jobs.includes("semantic"));
    if (jobs.length === 0) expect(result).toEqual({});
  });

  it("runs no query without folders", () => {
    expect(getFolderStatusProgress([" "], FOLDER_STATUS_JOBS)).toEqual({});
    expect(queries).toHaveLength(0);
  });
});
