/**
 * Uses a real SQLite connection when better-sqlite3 loads. Skips on an Electron-only native build.
 * This file must not statically import ./client or better-sqlite3.
 */
import { describe, expect, it } from "vitest";
import { FACE_STREAM_CANCELLED_FUNCTION } from "./face-stream-cancel-sql";
import { buildFolderFaceTabCoverageQuery } from "./folder-face-tab-coverage-sql";

function canOpenSqlite(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Database = require("better-sqlite3") as new (filename: string) => { close: () => void };
    const database = new Database(":memory:");
    database.close();
    return true;
  } catch {
    return false;
  }
}

const HAS_SQLITE = canOpenSqlite();

interface PlanRow {
  detail: string;
}

interface SqlDatabase {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...args: unknown[]): unknown[];
    get(...args: unknown[]): unknown;
  };
  function(name: string, options: { deterministic: boolean }, fn: () => number): void;
  close(): void;
}

function openMemoryDatabase(): SqlDatabase {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Database = require("better-sqlite3") as new (filename: string) => SqlDatabase;
  const database = new Database(":memory:");
  database.exec(`
    CREATE TABLE media_items (
      id TEXT PRIMARY KEY,
      library_id TEXT NOT NULL,
      source_path TEXT NOT NULL,
      filename TEXT NOT NULL,
      media_kind TEXT NOT NULL,
      deleted_at TEXT,
      face_detection_processed_at TEXT,
      face_detection_failed_at TEXT
    );
    CREATE INDEX idx_media_items_library_kind_source_path
      ON media_items (library_id, media_kind, source_path);
    INSERT INTO media_items (id, library_id, source_path, filename, media_kind, face_detection_processed_at)
    VALUES ('img', 'lib', 'C:\\photos\\a.jpg', 'a.jpg', 'image', '2026-01-01');
  `);
  return database;
}

describe.skipIf(!HAS_SQLITE)("face tab coverage query plan", () => {
  it("uses the library, kind, and path index", () => {
    const database = openMemoryDatabase();
    try {
      const query = buildFolderFaceTabCoverageQuery({
        folderPath: "C:\\photos",
        recursive: true,
        libraryId: "lib",
      });
      expect(query).not.toBeNull();
      const plan = database.prepare(`EXPLAIN QUERY PLAN ${query?.sql ?? ""}`).all(...(query?.args ?? [])) as PlanRow[];
      const detail = plan.map((row) => row.detail).join("\n");
      expect(detail).toContain("idx_media_items_library_kind_source_path");
    } finally {
      database.close();
    }
  });

  it("aborts the scan when the cancel flag is set", () => {
    const database = openMemoryDatabase();
    const flag = new Int32Array(new SharedArrayBuffer(4));
    database.function(FACE_STREAM_CANCELLED_FUNCTION, { deterministic: false }, () => {
      if (Atomics.load(flag, 0) !== 0) throw new Error("cancelled");
      return 0;
    });
    const query = buildFolderFaceTabCoverageQuery({
      folderPath: "C:\\photos",
      recursive: true,
      libraryId: "lib",
      watchCancellation: true,
    });
    try {
      expect(query).not.toBeNull();
      const rows = database.prepare(query?.sql ?? "").all(...(query?.args ?? [])) as Array<{ kind: string }>;
      expect(rows.map((row) => row.kind).sort()).toEqual(["image", "video"]);
      Atomics.store(flag, 0, 1);
      expect(() => database.prepare(query?.sql ?? "").all(...(query?.args ?? []))).toThrow(/cancel/i);
    } finally {
      database.close();
    }
  });
});
