import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SpeechAnalysisMetadata } from "@emk/media-metadata-core";
import { SPEECH_DETECTED_LANGUAGE_BACKFILL_SQL } from "./speech-detected-language-sql";

function canOpenSqlite(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Database = require("better-sqlite3") as new (file: string) => { close: () => void };
    const db = new Database(":memory:");
    db.close();
    return true;
  } catch {
    return false;
  }
}

const HAS_SQLITE = canOpenSqlite();
const LIBRARY_ID = "local-default";
const FOLDER = "C:\\Videos";

type ClientModule = typeof import("./client");
type CoverageModule = typeof import("./folder-ai-coverage");
type StoreModule = typeof import("./speech-analysis-store");

let client!: ClientModule;
let coverage!: CoverageModule;
let store!: StoreModule;
let tmpDir = "";

function insertVideo(options: {
  id: string;
  name: string;
  relativeDir?: string;
  processedAt?: string | null;
  failedAt?: string | null;
  language?: string | null;
  mediaKind?: "video" | "image";
}): void {
  const now = "2026-01-01T00:00:00.000Z";
  const dir = options.relativeDir ? `${FOLDER}\\${options.relativeDir}` : FOLDER;
  const sourcePath = `${dir}\\${options.name}`;
  client
    .getDesktopDatabase()
    .prepare(
      `INSERT INTO media_items (
        id, library_id, source_path, filename, media_kind,
        speech_analysis_processed_at, speech_analysis_failed_at, speech_detected_language,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      options.id,
      LIBRARY_ID,
      sourcePath,
      options.name,
      options.mediaKind ?? "video",
      options.processedAt ?? null,
      options.failedAt ?? null,
      options.language ?? null,
      now,
      now,
    );
}

describe.skipIf(!HAS_SQLITE)("speech detected language coverage", () => {
  beforeAll(async () => {
    client = await import("./client");
    coverage = await import("./folder-ai-coverage");
    store = await import("./speech-analysis-store");
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-lang-"));
    client.initDesktopDatabase(tmpDir);
  });

  afterEach(() => {
    client.__closeDesktopDatabaseForTesting();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("counts distinct languages and keeps the most common codes first", () => {
    insertVideo({ id: "en-1", name: "a.mp4", processedAt: "2026-02-01T00:00:00.000Z", language: "en" });
    insertVideo({ id: "en-2", name: "b.mp4", processedAt: "2026-02-01T00:00:00.000Z", language: "en" });
    insertVideo({ id: "fr-1", name: "c.mp4", processedAt: "2026-02-01T00:00:00.000Z", language: "fr" });
    insertVideo({ id: "silent", name: "d.mp4", processedAt: "2026-02-01T00:00:00.000Z", language: null });
    insertVideo({
      id: "failed",
      name: "e.mp4",
      processedAt: "2026-02-01T00:00:00.000Z",
      failedAt: "2026-02-02T00:00:00.000Z",
      language: "de",
    });
    insertVideo({ id: "photo", name: "photo.jpg", processedAt: "2026-02-01T00:00:00.000Z", language: "en", mediaKind: "image" });
    insertVideo({
      id: "nested",
      name: "f.mp4",
      relativeDir: "nested",
      processedAt: "2026-02-01T00:00:00.000Z",
      language: "es",
    });

    const direct = coverage.getFolderSpeechCoverage({ folderPath: FOLDER, recursive: false });
    expect(direct.languageCount).toBe(2);
    expect(direct.topLanguages).toEqual([
      { code: "en", count: 2 },
      { code: "fr", count: 1 },
    ]);
    expect(direct.totalImages).toBe(5);
    expect(direct.doneCount).toBe(4);
    expect(direct.failedCount).toBe(1);

    const tree = coverage.getFolderSpeechCoverage({ folderPath: FOLDER, recursive: true });
    expect(tree.languageCount).toBe(3);
    expect(tree.topLanguages?.slice(0, 3)).toEqual([
      { code: "en", count: 2 },
      { code: "es", count: 1 },
      { code: "fr", count: 1 },
    ]);
  });

  it("writes the language column on success and clears it when a later run fails", () => {
    insertVideo({ id: "clip", name: "clip.mp4" });
    const analysis: SpeechAnalysisMetadata = {
      processed_at: "2026-03-01T00:00:00.000Z",
      engine: "whisper.cpp",
      model: "large-v3-turbo",
      language: "EN",
      duration_ms: 1000,
      has_audio: true,
      has_speech: true,
      text: "hello",
      speaker_count: null,
      speakers: null,
      segments: [],
      options: { word_timestamps: false, silence_min_ms: 0, filler_detection: false },
    };
    expect(store.upsertSpeechAnalysisResult(`${FOLDER}\\clip.mp4`, analysis, LIBRARY_ID)).toBe("clip");
    const saved = client
      .getDesktopDatabase()
      .prepare(`SELECT speech_detected_language AS language FROM media_items WHERE id = ?`)
      .get("clip") as { language: string | null };
    expect(saved.language).toBe("en");

    store.markSpeechAnalysisFailed(`${FOLDER}\\clip.mp4`, "boom", LIBRARY_ID);
    const failed = client
      .getDesktopDatabase()
      .prepare(`SELECT speech_detected_language AS language FROM media_items WHERE id = ?`)
      .get("clip") as { language: string | null };
    expect(failed.language).toBeNull();
  });

  it("backfills the column from speech_analysis json for successful rows only", () => {
    const now = "2026-01-01T00:00:00.000Z";
    const db = client.getDesktopDatabase();
    db.prepare(
      `INSERT INTO media_items (
        id, library_id, source_path, filename, media_kind, ai_metadata,
        speech_analysis_processed_at, speech_analysis_failed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'video', ?, ?, ?, ?, ?)`,
    ).run(
      "ok",
      LIBRARY_ID,
      `${FOLDER}\\ok.mp4`,
      "ok.mp4",
      JSON.stringify({ speech_analysis: { language: "DE" } }),
      "2026-02-01T00:00:00.000Z",
      null,
      now,
      now,
    );
    db.prepare(
      `INSERT INTO media_items (
        id, library_id, source_path, filename, media_kind, ai_metadata,
        speech_analysis_processed_at, speech_analysis_failed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'video', ?, ?, ?, ?, ?)`,
    ).run(
      "bad",
      LIBRARY_ID,
      `${FOLDER}\\bad.mp4`,
      "bad.mp4",
      JSON.stringify({ speech_analysis: { language: "es" } }),
      "2026-02-01T00:00:00.000Z",
      "2026-02-03T00:00:00.000Z",
      now,
      now,
    );

    db.exec(SPEECH_DETECTED_LANGUAGE_BACKFILL_SQL);
    const rows = db
      .prepare(`SELECT id, speech_detected_language AS language FROM media_items ORDER BY id`)
      .all() as Array<{ id: string; language: string | null }>;
    expect(rows).toEqual([
      { id: "bad", language: null },
      { id: "ok", language: "de" },
    ]);
  });
});
