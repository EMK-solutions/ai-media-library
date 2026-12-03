import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatabaseStartupStage } from "../../src/shared/database-startup";

vi.mock("../face-rotation-check", () => ({
  setDatabaseProvider: vi.fn(),
}));

import { setDatabaseProvider } from "../face-rotation-check";
import {
  __closeDesktopDatabaseForTesting,
  getDesktopDatabase,
  initDesktopDatabase,
  initDesktopDatabaseWithProgress,
} from "../db/client";
import { initializeDesktopDatabaseForLaunch } from "./initialize-database";

function canOpenSqlite(): boolean {
  try {
    const database = new Database(":memory:");
    database.close();
    return true;
  } catch {
    return false;
  }
}

const HAS_SQLITE = canOpenSqlite();
const LIBRARY_ID = "local-default";

function removeDir(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}

function insertAnalyzedItem(id: string): void {
  const now = "2026-01-01T00:00:00.000Z";
  getDesktopDatabase()
    .prepare(
      `INSERT INTO media_items (
        id, library_id, source_path, filename, media_kind,
        ai_metadata, photo_analysis_processed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'image', ?, ?, ?, ?)`,
    )
    .run(
      id,
      LIBRARY_ID,
      `/library/${id}.jpg`,
      `${id}.jpg`,
      JSON.stringify({ image_analysis: { title: "Beach", description: "Sand" } }),
      now,
      now,
      now,
    );
}

function ftsIds(): string[] {
  const rows = getDesktopDatabase()
    .prepare("SELECT media_item_id FROM media_items_fts")
    .all() as Array<{ media_item_id: string }>;
  return rows.map((row) => row.media_item_id);
}

describe.skipIf(!HAS_SQLITE)("desktop database startup", () => {
  const dirs: string[] = [];

  afterEach(() => {
    __closeDesktopDatabaseForTesting();
    vi.clearAllMocks();
    for (const dir of dirs.splice(0)) {
      removeDir(dir);
    }
  });

  function tempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-db-startup-"));
    dirs.push(dir);
    return dir;
  }

  it("finishes synchronously when no progress listener is attached", () => {
    const dir = tempDir();
    initDesktopDatabase(dir);
    const row = getDesktopDatabase().prepare("SELECT COUNT(*) AS cnt FROM schema_migrations").get() as {
      cnt: number;
    };
    expect(row.cnt).toBeGreaterThan(0);
  });

  it("reports stages in order and publishes ready only after the database is usable", async () => {
    const dir = tempDir();
    const stages: DatabaseStartupStage[] = [];
    await initializeDesktopDatabaseForLaunch(dir, async (stage) => {
      stages.push(stage);
      if (stage === "opening") {
        expect(() => getDesktopDatabase()).toThrow(/not initialized/);
        expect(setDatabaseProvider).not.toHaveBeenCalled();
      }
      if (stage === "ready") {
        expect(setDatabaseProvider).toHaveBeenCalledTimes(1);
        expect(getDesktopDatabase().prepare("SELECT 1 AS ok").get()).toEqual({ ok: 1 });
      }
    });
    expect(stages).toEqual([
      "opening",
      "schema",
      "migrations",
      "reconcile",
      "search-index",
      "ready",
    ]);
  });

  it("does not emit ready when the database file cannot be opened", async () => {
    const dir = tempDir();
    const blocker = path.join(dir, "not-a-directory");
    fs.writeFileSync(blocker, "x");
    const stages: DatabaseStartupStage[] = [];
    await expect(
      initializeDesktopDatabaseForLaunch(path.join(blocker, "child"), async (stage) => {
        stages.push(stage);
      }),
    ).rejects.toThrow();
    expect(stages).toEqual(["opening"]);
    expect(() => getDesktopDatabase()).toThrow(/not initialized/);
    expect(setDatabaseProvider).not.toHaveBeenCalled();
  });

  it("backfills the search index when analyzed items exist and the index is empty", async () => {
    const dir = tempDir();
    initDesktopDatabase(dir);
    insertAnalyzedItem("item-analyzed");
    expect(ftsIds()).toEqual([]);
    __closeDesktopDatabaseForTesting();

    const stages: DatabaseStartupStage[] = [];
    await initDesktopDatabaseWithProgress(dir, async (stage) => {
      stages.push(stage);
    });
    expect(stages).toContain("search-index");
    expect(ftsIds()).toEqual(["item-analyzed"]);
  });

  it("skips search-index backfill when the index already has rows", () => {
    const dir = tempDir();
    initDesktopDatabase(dir);
    insertAnalyzedItem("item-analyzed");
    getDesktopDatabase()
      .prepare(
        `INSERT INTO media_items_fts (
          media_item_id, library_id, title, description, location, category, rating_tokens
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run("existing", LIBRARY_ID, "Existing", "Row", "", "", "");
    __closeDesktopDatabaseForTesting();

    initDesktopDatabase(dir);
    expect(ftsIds()).toEqual(["existing"]);
  });
});
