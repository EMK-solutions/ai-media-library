import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseStartupStage } from "../../src/shared/database-startup";

vi.mock("../face-rotation-check", () => ({
  setDatabaseProvider: vi.fn(),
}));

vi.mock("../library-profiles/registry", async (importOriginal) => {
  const original = await importOriginal<typeof import("../library-profiles/registry")>();
  return { ...original, markLibraryInitialized: vi.fn(original.markLibraryInitialized) };
});

import { setDatabaseProvider } from "../face-rotation-check";
import {
  __closeDesktopDatabaseForTesting,
  getDesktopDatabase,
  initDesktopDatabase,
  initDesktopDatabaseWithProgress,
} from "../db/client";
import {
  __resetActiveLibraryForTesting,
  getActiveLibraryOpenState,
  resolveActiveLibrary,
} from "../library-profiles/active-library";
import { MissingDatabaseFileError } from "../library-profiles/library-files";
import { markLibraryInitialized } from "../library-profiles/registry";
import {
  createInitialRegistry,
  parseLibraryRegistry,
  serializeLibraryRegistry,
  type LibraryRegistry,
} from "../library-profiles/registry-format";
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
    __resetActiveLibraryForTesting();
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

describe.skipIf(!HAS_SQLITE)("database startup of the active library", () => {
  const CREATED_AT = "2026-01-01T00:00:00.000Z";
  let userDataPath: string;
  let listPath: string;
  let defaultDbPath: string;
  let secondDir: string;
  let secondDbPath: string;

  beforeEach(() => {
    userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-db-library-"));
    listPath = path.join(userDataPath, "libraries.json");
    defaultDbPath = path.join(userDataPath, "desktop-media.db");
    secondDir = path.join(userDataPath, "libraries", "second");
    secondDbPath = path.join(secondDir, "desktop-media.db");
    vi.stubEnv("EMK_DESKTOP_RESET_DB", undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    stopApp();
    vi.unstubAllEnvs();
    vi.mocked(console.error).mockRestore();
    vi.mocked(console.warn).mockRestore();
    vi.clearAllMocks();
    removeDir(userDataPath);
  });

  function stopApp(): void {
    __closeDesktopDatabaseForTesting();
    __resetActiveLibraryForTesting();
  }

  /** Like a new app process: resolves the active library, then opens its database. */
  async function startApp(stages: DatabaseStartupStage[] = []): Promise<void> {
    stopApp();
    resolveActiveLibrary(userDataPath);
    await initializeDesktopDatabaseForLaunch(userDataPath, async (stage) => {
      stages.push(stage);
    });
  }

  function writeList(options: {
    active: "default" | "second";
    defaultInitialized?: boolean;
    secondInitializedAt?: string | null;
  }): void {
    const initial = createInitialRegistry({
      now: CREATED_AT,
      defaultDatabaseExists: options.defaultInitialized ?? false,
    });
    const second = {
      id: "second",
      name: "Documents",
      dataDir: "libraries/second",
      createdAt: CREATED_AT,
      initializedAt: options.secondInitializedAt ?? null,
      removedAt: null,
    };
    fs.writeFileSync(
      listPath,
      serializeLibraryRegistry({
        ...initial,
        activeLibraryId: options.active,
        libraries: [...initial.libraries, second],
      }),
    );
  }

  function readList(): LibraryRegistry {
    const parsed = parseLibraryRegistry(fs.readFileSync(listPath, "utf-8"));
    if (parsed.status !== "ok") {
      throw new Error(`unexpected list status: ${parsed.status}`);
    }
    return parsed.registry;
  }

  function initializedAt(libraryId: string): string | null | undefined {
    return readList().libraries.find((library) => library.id === libraryId)?.initializedAt;
  }

  function itemIds(): string[] {
    const rows = getDesktopDatabase().prepare("SELECT id FROM media_items").all() as Array<{ id: string }>;
    return rows.map((row) => row.id);
  }

  async function expectMissingDatabase(dbPath: string): Promise<void> {
    const before = fs.readdirSync(userDataPath, { recursive: true });
    const stages: DatabaseStartupStage[] = [];
    const error: unknown = await startApp(stages).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(MissingDatabaseFileError);
    expect(error).toMatchObject({
      dbPath,
      message: `The database file of this library is missing or empty: ${dbPath}. The app did not create a new one.`,
    });
    expect(fs.readdirSync(userDataPath, { recursive: true })).toEqual(before);
    expect(stages).toEqual(["opening"]);
    expect(getActiveLibraryOpenState()).toBe("failed");
  }

  it("uses the app data folder without a list, and creates no list", async () => {
    await startApp();

    expect(fs.existsSync(defaultDbPath)).toBe(true);
    expect(fs.existsSync(listPath)).toBe(false);
    expect(fs.existsSync(`${listPath}.bak`)).toBe(false);
    expect(fs.existsSync(path.join(userDataPath, "libraries"))).toBe(false);
    expect(getActiveLibraryOpenState()).toBe("open");
  });

  it("creates a deleted database again when there is no list", async () => {
    await startApp();
    insertAnalyzedItem("old");
    stopApp();
    fs.rmSync(defaultDbPath);

    await startApp();

    expect(itemIds()).toEqual([]);
    expect(getActiveLibraryOpenState()).toBe("open");
  });

  it("creates the second library's database in its own folder and records the first open", async () => {
    writeList({ active: "second" });
    const defaultEntry = readList().libraries[0];

    await startApp();

    expect(fs.existsSync(secondDbPath)).toBe(true);
    expect(fs.existsSync(defaultDbPath)).toBe(false);
    expect(initializedAt("second")).toEqual(expect.any(String));
    expect(readList().libraries[0]).toEqual(defaultEntry);
    expect(getActiveLibraryOpenState()).toBe("open");
  });

  it("reopens the second library with its data and keeps the recorded time", async () => {
    writeList({ active: "second" });
    await startApp();
    insertAnalyzedItem("kept");
    const firstOpen = initializedAt("second");
    expect(firstOpen).toEqual(expect.any(String));

    await startApp();

    expect(itemIds()).toEqual(["kept"]);
    expect(initializedAt("second")).toBe(firstOpen);
    expect(markLibraryInitialized).toHaveBeenCalledTimes(1);
  });

  it("refuses to create a missing database file of a library that had one", async () => {
    writeList({ active: "second", secondInitializedAt: CREATED_AT });
    fs.mkdirSync(secondDir, { recursive: true });

    await expectMissingDatabase(secondDbPath);
  });

  it("refuses to create a missing folder of a library that had a database", async () => {
    writeList({ active: "second", secondInitializedAt: CREATED_AT });

    await expectMissingDatabase(secondDbPath);
  });

  it("refuses to fill an empty database file of a library that had one", async () => {
    writeList({ active: "second", secondInitializedAt: CREATED_AT });
    fs.mkdirSync(secondDir, { recursive: true });
    fs.writeFileSync(secondDbPath, "");

    await expectMissingDatabase(secondDbPath);
    expect(fs.statSync(secondDbPath).size).toBe(0);
  });

  it("protects a listed default library too", async () => {
    writeList({ active: "default", defaultInitialized: true });

    await expectMissingDatabase(defaultDbPath);
  });

  it("resets only the active library's database", async () => {
    await startApp();
    insertAnalyzedItem("default-item");
    stopApp();
    const defaultBytes = fs.readFileSync(defaultDbPath);
    writeList({ active: "second", defaultInitialized: true });
    await startApp();
    insertAnalyzedItem("second-item");
    vi.stubEnv("EMK_DESKTOP_RESET_DB", "1");

    await startApp();

    expect(itemIds()).toEqual([]);
    expect(fs.readFileSync(defaultDbPath).equals(defaultBytes)).toBe(true);
  });

  it("creates the active library's missing database on a reset", async () => {
    await startApp();
    stopApp();
    const defaultBytes = fs.readFileSync(defaultDbPath);
    writeList({ active: "second", defaultInitialized: true, secondInitializedAt: CREATED_AT });
    vi.stubEnv("EMK_DESKTOP_RESET_DB", "1");

    await startApp();

    expect(fs.existsSync(secondDbPath)).toBe(true);
    expect(itemIds()).toEqual([]);
    expect(fs.readFileSync(defaultDbPath).equals(defaultBytes)).toBe(true);
  });

  it("reports an unusable list before any stage and creates no database", async () => {
    fs.writeFileSync(listPath, "{ damaged");
    const stages: DatabaseStartupStage[] = [];

    await expect(startApp(stages)).rejects.toThrow(
      `The list of libraries is damaged and has no usable backup: ${listPath}. Nothing was changed.`,
    );

    expect(stages).toEqual([]);
    expect(fs.readdirSync(userDataPath)).toEqual(["libraries.json"]);
  });

  it("still becomes ready when the first open cannot be recorded", async () => {
    writeList({ active: "second" });
    vi.mocked(markLibraryInitialized).mockRejectedValueOnce(new Error("disk full"));
    const stages: DatabaseStartupStage[] = [];

    await startApp(stages);

    expect(stages.at(-1)).toBe("ready");
    expect(getActiveLibraryOpenState()).toBe("open");
    expect(initializedAt("second")).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });
});
