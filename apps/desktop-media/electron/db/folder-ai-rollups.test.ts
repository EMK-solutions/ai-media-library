import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderAiSidebarRollup } from "../../src/shared/ipc";
import { MULTIMODAL_EMBED_MODEL } from "../semantic-embeddings";
import { folderCoverageToSidebarRollup, getFolderAiCoverage, getFolderAiRollupsForPaths } from "./folder-ai-coverage";

interface TestDatabase {
  exec(sql: string): void;
  prepare(sql: string): { run(...args: unknown[]): unknown; all(...args: unknown[]): unknown[] };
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

vi.mock("./client", () => ({ getDesktopDatabase: () => database }));

type JobResult = "done" | "failed" | "open" | "failedAgain" | "repaired";
type SearchResult = "ready" | "failed" | "open";

/** `failedAgain`: a success and a later failure. `repaired`: a failure and a later success. */
const JOB_TIMES: Record<JobResult, { processedAt: string | null; failedAt: string | null }> = {
  done: { processedAt: EARLY, failedAt: null },
  failed: { processedAt: null, failedAt: EARLY },
  open: { processedAt: null, failedAt: null },
  failedAgain: { processedAt: EARLY, failedAt: LATE },
  repaired: { processedAt: LATE, failedAt: EARLY },
};

let nextId = 0;

function addFile(options: {
  face: JobResult;
  photo?: JobResult;
  search?: SearchResult;
  video?: boolean;
  folder?: string;
  deleted?: boolean;
}): void {
  nextId += 1;
  const id = `item-${nextId}`;
  const filename = options.video ? `${id}.mp4` : `${id}.jpg`;
  const photo = JOB_TIMES[options.photo ?? "open"];
  const face = JOB_TIMES[options.face];
  database
    .prepare(`INSERT INTO media_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`)
    .run(
      id,
      LIBRARY_ID,
      `${options.folder ?? FOLDER}\\${filename}`,
      filename,
      options.video ? "video" : "image",
      null,
      options.deleted ? EARLY : null,
      photo.processedAt,
      photo.failedAt,
      face.processedAt,
      face.failedAt,
    );
  if (options.search && options.search !== "open") {
    database
      .prepare(`INSERT INTO media_embeddings VALUES (?, ?, 'image', ?, ?)`)
      .run(id, LIBRARY_ID, MULTIMODAL_EMBED_MODEL, options.search);
  }
}

function treeRollup(includeVideos = false): FolderAiSidebarRollup | undefined {
  return getFolderAiRollupsForPaths([FOLDER], undefined, { includeVideosInFaceCoverage: includeVideos })[FOLDER];
}

/** What the counts of the dashboard give for the same folder. */
function dashboardRollup(includeVideos = false): FolderAiSidebarRollup {
  return folderCoverageToSidebarRollup(
    getFolderAiCoverage({
      folderPath: FOLDER,
      recursive: true,
      includeVideosInFaceCoverage: includeVideos,
      sections: ["face", "semantic", "photo"],
    }),
  );
}

beforeEach(() => {
  database = new DatabaseSync(":memory:");
  database.exec(`
    CREATE TABLE media_items (
      id TEXT PRIMARY KEY, library_id TEXT, source_path TEXT, filename TEXT, media_kind TEXT, mime_type TEXT,
      deleted_at TEXT, photo_analysis_processed_at TEXT, photo_analysis_failed_at TEXT,
      face_detection_processed_at TEXT, face_detection_failed_at TEXT, ai_metadata TEXT
    );
    CREATE TABLE media_embeddings (
      media_item_id TEXT, library_id TEXT, embedding_type TEXT, model_version TEXT, embedding_status TEXT
    );
    CREATE TABLE media_face_instances (id TEXT, media_item_id TEXT, library_id TEXT, tag_id TEXT);
    CREATE TABLE media_item_person_suggestions (media_item_id TEXT, library_id TEXT, exemplar_face_instance_id TEXT);
  `);
});

afterEach(() => database.close());

describe("getFolderAiRollupsForPaths counts failed files like the dashboard", () => {
  const done = { face: "done", photo: "done", search: "ready" } as const;
  const failed = { face: "failed", photo: "failed", search: "failed" } as const;

  it.each<[string, Array<Parameters<typeof addFile>[0]>, FolderAiSidebarRollup]>([
    ["everything succeeded", [done, done], "all_done"],
    ["one file failed in face detection", [done, { ...done, face: "failed" }], "all_done"],
    ["one file failed in AI search", [done, { ...done, search: "failed" }], "all_done"],
    ["one file failed in image analysis", [done, { ...done, photo: "failed" }], "all_done"],
    ["one job failed for every file", [{ ...done, face: "failed" }, { ...done, face: "failed" }], "all_done"],
    ["every job failed for every file", [failed, failed], "failed"],
    ["everything failed but one file is new", [failed, { face: "open" }], "partial"],
    ["a later failure replaces the success", [{ face: "failedAgain", photo: "failedAgain", search: "failed" }], "failed"],
    ["a later success replaces the failure", [{ face: "repaired", photo: "repaired", search: "ready" }], "all_done"],
    ["a failed file and an open one", [{ ...done, search: "failed" }, { ...done, search: "open" }], "partial"],
    ["only image analysis is open", [{ ...done, search: "failed", photo: "open" }, { ...done, photo: "open" }], "photo_analysis_waiting"],
    ["image analysis failed for one file and is open for another", [{ ...done, photo: "failed" }, { ...done, photo: "open" }], "photo_analysis_waiting"],
    ["nothing was started", [{ face: "open" }, { face: "open" }], "not_done"],
    ["the folder has no files", [], "empty"],
  ])("%s", (_name, files, expected) => {
    for (const file of files) addFile(file);
    expect(treeRollup()).toBe(expected);
    expect(dashboardRollup()).toBe(expected);
  });

  it("counts failed videos in face detection only when videos are part of it", () => {
    addFile(done);
    addFile({ face: "failed", video: true });
    expect([treeRollup(true), dashboardRollup(true)]).toEqual(["all_done", "all_done"]);
    addFile({ face: "open", video: true });
    expect([treeRollup(true), dashboardRollup(true)]).toEqual(["partial", "partial"]);
    expect([treeRollup(false), dashboardRollup(false)]).toEqual(["all_done", "all_done"]);
  });

  it("is failed for a folder of videos that all failed", () => {
    addFile({ face: "failed", video: true });
    expect([treeRollup(true), dashboardRollup(true)]).toEqual(["failed", "failed"]);
  });

  it("answers for several folders, with subfolders and without deleted files", () => {
    addFile({ ...failed, folder: `${FOLDER}\\Day 1` });
    addFile({ ...done, folder: `${FOLDER}\\Day 2` });
    addFile({ face: "open", folder: `${FOLDER}\\Day 2`, deleted: true });
    expect(getFolderAiRollupsForPaths([FOLDER, `${FOLDER}\\Day 1`, `${FOLDER}\\Day 2`])).toEqual({
      [FOLDER]: "all_done",
      [`${FOLDER}\\Day 1`]: "failed",
      [`${FOLDER}\\Day 2`]: "all_done",
    });
  });
});
