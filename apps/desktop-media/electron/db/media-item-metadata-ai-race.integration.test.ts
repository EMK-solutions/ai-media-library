/** Needs a real SQLite DB. Skipped when `better-sqlite3` is built for another Node version. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SpeechAnalysisMetadata } from "@emk/media-metadata-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reading = vi.hoisted(() => ({ whileReading: (): void => undefined }));

vi.mock("./keyword-search", () => ({ syncFtsForMediaItem: vi.fn() }));
vi.mock("../lib/extract-video-metadata-exiftool", () => ({
  extractVideoMetadataWithExifTool: async () => {
    reading.whileReading();
    return { mimeType: "video/mp4", metadataError: null, videoDurationSec: 5 };
  },
}));

function canOpenSqlite(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Database = require("better-sqlite3") as new (file: string) => { close: () => void };
    new Database(":memory:").close();
    return true;
  } catch {
    return false;
  }
}

const SPEECH: SpeechAnalysisMetadata = {
  processed_at: "2026-01-01T00:00:00.000Z",
  has_speech: true,
  language: "en",
  text: "hello there",
} as SpeechAnalysisMetadata;

describe.skipIf(!canOpenSqlite())("metadata scan while an AI job saves its result", () => {
  let dir: string;

  beforeEach(async () => {
    const client = await import("./client");
    client.__closeDesktopDatabaseForTesting();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-media-race-"));
    client.initDesktopDatabase(dir);
  });

  afterEach(async () => {
    (await import("./client")).__closeDesktopDatabaseForTesting();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("keeps a transcript that was saved while the file was read", async () => {
    const { upsertMediaItemFromFilePath, getMediaItemMetadataByPaths } = await import("./media-item-metadata");
    const { upsertSpeechAnalysisResult } = await import("./speech-analysis-store");
    const filePath = path.join(dir, "talk.mp4");
    fs.writeFileSync(filePath, "video");
    await upsertMediaItemFromFilePath({ filePath });

    fs.writeFileSync(filePath, "changed video");
    reading.whileReading = () => {
      expect(upsertSpeechAnalysisResult(filePath, SPEECH)).not.toBeNull();
    };
    const result = await upsertMediaItemFromFilePath({ filePath });

    expect(result.status).toBe("updated");
    const saved = getMediaItemMetadataByPaths([filePath])[filePath]?.aiMetadata;
    expect(saved).toMatchObject({ speech_analysis: { text: "hello there" } });
  });
});
