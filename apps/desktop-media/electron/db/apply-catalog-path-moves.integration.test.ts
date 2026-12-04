/**
 * A renamed file keeps the catalog row, including face rows and the search embedding.
 * Skipped when better-sqlite3 cannot load.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./keyword-search", () => ({
  syncFtsForMediaItem: vi.fn(),
}));

function canOpenSqlite(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Database = require("better-sqlite3") as new (path: string) => { close: () => void };
    const d = new Database(":memory:");
    d.close();
    return true;
  } catch {
    return false;
  }
}

const HAS_SQLITE = canOpenSqlite();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, "../../test-assets/e2e-photos/face-detect-sample-01.jpg");
const HASH = `${"ab".repeat(32)}`;
const DEFAULT_LIBRARY_ID = "local-default";

type DbModules = {
  __closeDesktopDatabaseForTesting: () => void;
  getDesktopDatabase: typeof import("./client").getDesktopDatabase;
  initDesktopDatabase: typeof import("./client").initDesktopDatabase;
  upsertMediaItemFromFilePath: typeof import("./media-item-metadata").upsertMediaItemFromFilePath;
  reconcileFolder: typeof import("./media-item-reconciliation").reconcileFolder;
  preserveCatalogRowsForRenames: typeof import("./apply-catalog-path-moves").preserveCatalogRowsForRenames;
};

let dbm!: DbModules;

function observedForPath(filePath: string, strongHash: string): import("./file-identity").ObservedFileState {
  const st = fs.statSync(filePath);
  return {
    currentPath: filePath,
    fileSize: st.size,
    mtimeMs: Math.trunc(st.mtimeMs),
    ctimeMs: Math.trunc(st.ctimeMs),
    quickFingerprint: `${st.size}:${Math.trunc(st.mtimeMs)}`,
    strongHash,
    duplicateGroupId: null,
    lastSeenAt: new Date().toISOString(),
  };
}

describe.skipIf(!HAS_SQLITE)("preserveCatalogRowsForRenames", () => {
  let tmpRoot: string;

  beforeAll(async () => {
    const client = await import("./client");
    const meta = await import("./media-item-metadata");
    const recon = await import("./media-item-reconciliation");
    const moves = await import("./apply-catalog-path-moves");
    dbm = {
      __closeDesktopDatabaseForTesting: client.__closeDesktopDatabaseForTesting,
      getDesktopDatabase: client.getDesktopDatabase,
      initDesktopDatabase: client.initDesktopDatabase,
      upsertMediaItemFromFilePath: meta.upsertMediaItemFromFilePath,
      reconcileFolder: recon.reconcileFolder,
      preserveCatalogRowsForRenames: moves.preserveCatalogRowsForRenames,
    };
  });

  beforeEach(() => {
    dbm.__closeDesktopDatabaseForTesting();
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "emk-rename-catalog-"));
    dbm.initDesktopDatabase(tmpRoot);
  });

  afterEach(() => {
    dbm.__closeDesktopDatabaseForTesting();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  async function catalogWithPipelineData(filePath: string): Promise<string> {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.copyFileSync(FIXTURE, filePath);
    const upsert = await dbm.upsertMediaItemFromFilePath({
      filePath,
      observedState: observedForPath(filePath, HASH),
    });
    const mediaItemId = upsert.mediaItemId;
    if (!mediaItemId) throw new Error("expected a catalog row");
    const now = new Date().toISOString();
    const db = dbm.getDesktopDatabase();
    db.prepare(
      `UPDATE media_items SET face_detection_processed_at = ? WHERE id = ? AND library_id = ?`,
    ).run(now, mediaItemId, DEFAULT_LIBRARY_ID);
    db.prepare(
      `INSERT INTO media_face_instances (
        id, library_id, media_item_id, source, confidence, created_at, updated_at
      ) VALUES (?, ?, ?, 'auto', 0.9, ?, ?)`,
    ).run(randomUUID(), DEFAULT_LIBRARY_ID, mediaItemId, now, now);
    db.prepare(
      `INSERT INTO media_embeddings (
        id, library_id, media_item_id, embedding_type, model_version, dimension,
        vector_json, embedding_source, embedding_status, created_at, updated_at
      ) VALUES (?, ?, ?, 'image', 'test-model', 1, '[0.1]', 'direct_image', 'ready', ?, ?)`,
    ).run(randomUUID(), DEFAULT_LIBRARY_ID, mediaItemId, now, now);
    return mediaItemId;
  }

  function expectPipelineKept(mediaItemId: string, newPath: string): void {
    const db = dbm.getDesktopDatabase();
    const row = db
      .prepare(
        `SELECT source_path, deleted_at, face_detection_processed_at
         FROM media_items WHERE id = ? AND library_id = ?`,
      )
      .get(mediaItemId, DEFAULT_LIBRARY_ID) as {
      source_path: string;
      deleted_at: string | null;
      face_detection_processed_at: string | null;
    };
    expect(row.source_path).toBe(newPath);
    expect(row.deleted_at).toBeNull();
    expect(row.face_detection_processed_at).not.toBeNull();
    const faces = db
      .prepare(`SELECT COUNT(*) AS c FROM media_face_instances WHERE media_item_id = ?`)
      .get(mediaItemId) as { c: number };
    const embeddings = db
      .prepare(`SELECT COUNT(*) AS c FROM media_embeddings WHERE media_item_id = ?`)
      .get(mediaItemId) as { c: number };
    expect(faces.c).toBe(1);
    expect(embeddings.c).toBe(1);
  }

  it("follows a quick-scan move and does not delete the row when the old folder is empty", async () => {
    const oldDir = path.join(tmpRoot, "Old");
    const newDir = path.join(tmpRoot, "New");
    const oldPath = path.join(oldDir, "photo.jpg");
    const newPath = path.join(newDir, "photo.jpg");
    const mediaItemId = await catalogWithPipelineData(oldPath);
    fs.mkdirSync(newDir);
    fs.renameSync(oldPath, newPath);
    const stat = fs.statSync(newPath);

    const result = dbm.preserveCatalogRowsForRenames({
      catalogMoves: [{ previousPath: oldPath, newPath }],
      rootFolderPath: tmpRoot,
      diskPaths: [newPath],
      observedByPath: { [newPath]: { strongHash: HASH, fileSize: stat.size } },
    });
    expect(result.movedByQuickScan).toBe(1);

    const reconciled = dbm.reconcileFolder(oldDir, new Set());
    expect(reconciled.softDeleted).toBe(0);
    expectPipelineKept(mediaItemId, newPath);
  });

  it("follows a full-scan hash match when no quick-scan pair was supplied", async () => {
    const oldDir = path.join(tmpRoot, "Old", "trip");
    const newDir = path.join(tmpRoot, "New", "trip");
    const oldPath = path.join(oldDir, "photo.jpg");
    const newPath = path.join(newDir, "photo.jpg");
    const mediaItemId = await catalogWithPipelineData(oldPath);
    fs.mkdirSync(newDir, { recursive: true });
    fs.renameSync(oldPath, newPath);
    const stat = fs.statSync(newPath);

    const result = dbm.preserveCatalogRowsForRenames({
      catalogMoves: [],
      rootFolderPath: tmpRoot,
      diskPaths: [newPath],
      observedByPath: { [newPath]: { strongHash: HASH, fileSize: stat.size } },
    });
    expect(result.movedByHash).toBe(1);
    const reconciled = dbm.reconcileFolder(oldDir, new Set());
    expect(reconciled.softDeleted).toBe(0);
    expectPipelineKept(mediaItemId, newPath);
  });

  it("does not move either copy when two renamed files share only a file name", async () => {
    const oldA = path.join(tmpRoot, "OldA", "photo.jpg");
    const oldB = path.join(tmpRoot, "OldB", "photo.jpg");
    const newA = path.join(tmpRoot, "NewA", "photo.jpg");
    const newB = path.join(tmpRoot, "NewB", "photo.jpg");
    const idA = await catalogWithPipelineData(oldA);
    const idB = await catalogWithPipelineData(oldB);
    fs.mkdirSync(path.dirname(newA), { recursive: true });
    fs.mkdirSync(path.dirname(newB), { recursive: true });
    fs.renameSync(oldA, newA);
    fs.renameSync(oldB, newB);
    const sizeA = fs.statSync(newA).size;
    const sizeB = fs.statSync(newB).size;

    const result = dbm.preserveCatalogRowsForRenames({
      catalogMoves: [],
      rootFolderPath: tmpRoot,
      diskPaths: [newA, newB],
      observedByPath: {
        [newA]: { strongHash: HASH, fileSize: sizeA },
        [newB]: { strongHash: HASH, fileSize: sizeB },
      },
    });
    expect(result.movedByHash).toBe(0);

    const db = dbm.getDesktopDatabase();
    const paths = db
      .prepare(`SELECT id, source_path FROM media_items WHERE library_id = ? ORDER BY id`)
      .all(DEFAULT_LIBRARY_ID) as Array<{ id: string; source_path: string }>;
    const byId = new Map(paths.map((row) => [row.id, row.source_path]));
    expect(byId.get(idA)).toBe(oldA);
    expect(byId.get(idB)).toBe(oldB);
  });
});
