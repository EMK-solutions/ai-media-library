import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import type { FolderAiSummaryCacheSaveRequest } from "../../src/shared/ipc";
import {
  FOLDER_AI_SUMMARY_CACHE_MIGRATION_SQL,
  invalidateFolderAiSummaryCache,
  readFolderAiSummaryCacheSnapshot,
  resolveFolderAiSummaryCacheSlot,
  saveFolderAiSummaryCacheSnapshot,
} from "./folder-ai-summary-cache";
import { __closeDesktopDatabaseForTesting, getDesktopDatabase, initDesktopDatabase } from "./client";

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
const HOUR_MS = 60 * 60 * 1000;
const POLICY = { ttlHours: 4, fingerprint: "fp-a" };

function openCacheDb(): Database.Database {
  const database = new Database(":memory:");
  database.exec(FOLDER_AI_SUMMARY_CACHE_MIGRATION_SQL);
  return database;
}

function snapshotRequest(folderPath: string, marker: string): FolderAiSummaryCacheSaveRequest {
  const overview = {
    folderPath,
    recursive: true,
    totalImages: 1,
    totalVideos: 0,
    scanFreshness: {
      lastMetadataScanCompletedAt: null,
      oldestFolderScanCompletedAt: null,
      oldestMetadataExtractedAt: null,
      lastMetadataExtractedAt: null,
      scannedCount: 0,
      unscannedCount: 0,
      totalMedia: 0,
      folderTreeQuickScan: null,
    },
  };
  return {
    folderPath,
    overview: {
      selectedWithSubfolders: overview,
      selectedDirectOnly: { ...overview, recursive: false },
      hasDirectSubfolders: true,
      subfolders: [],
    },
    treeScan: { hasDirectSubfolders: true, quickScan: null, quickScanBreakdown: null },
    coverageRecursive: { folderPath, recursive: true, marker } as unknown as FolderAiSummaryCacheSaveRequest["coverageRecursive"],
    coverageDirect: { folderPath, recursive: false, marker } as unknown as FolderAiSummaryCacheSaveRequest["coverageDirect"],
  };
}

describe.skipIf(!HAS_SQLITE)("folder AI summary cache", () => {
  const dirs: string[] = [];

  afterEach(() => {
    __closeDesktopDatabaseForTesting();
    for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("creates the table from the desktop migration", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "emk-summary-cache-"));
    dirs.push(dir);
    initDesktopDatabase(dir);
    const row = getDesktopDatabase()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'folder_ai_summary_cache'")
      .get() as { name: string } | undefined;
    expect(row?.name).toBe("folder_ai_summary_cache");
  });

  it("returns a stored slot without computing again, and bypass computes", async () => {
    const database = openCacheDb();
    let computes = 0;
    const compute = (): { n: number } => {
      computes += 1;
      return { n: computes };
    };
    const first = await resolveFolderAiSummaryCacheSlot({
      database,
      policy: POLICY,
      nowMs: 1_000,
      folderPath: "C:\\Photos",
      slot: "overview",
      bypassCache: false,
      eligible: true,
      compute,
    });
    const second = await resolveFolderAiSummaryCacheSlot({
      database,
      policy: POLICY,
      nowMs: 2_000,
      folderPath: "c:/photos",
      slot: "overview",
      bypassCache: false,
      eligible: true,
      compute,
    });
    const forced = await resolveFolderAiSummaryCacheSlot({
      database,
      policy: POLICY,
      nowMs: 3_000,
      folderPath: "C:/photos",
      slot: "overview",
      bypassCache: true,
      eligible: true,
      compute,
    });
    expect(first).toEqual({ n: 1 });
    expect(second).toEqual({ n: 1 });
    expect(forced).toEqual({ n: 2 });
    expect(computes).toBe(2);
    database.close();
  });

  it("misses when the fingerprint or TTL does not match", async () => {
    const database = openCacheDb();
    let computes = 0;
    const compute = (): { n: number } => {
      computes += 1;
      return { n: computes };
    };
    await resolveFolderAiSummaryCacheSlot({
      database,
      policy: POLICY,
      nowMs: 0,
      folderPath: "C:/photos",
      slot: "treeScan",
      bypassCache: false,
      eligible: true,
      compute,
    });
    await resolveFolderAiSummaryCacheSlot({
      database,
      policy: { ttlHours: 4, fingerprint: "fp-b" },
      nowMs: 10,
      folderPath: "C:/photos",
      slot: "treeScan",
      bypassCache: false,
      eligible: true,
      compute,
    });
    await resolveFolderAiSummaryCacheSlot({
      database,
      policy: POLICY,
      nowMs: 4 * HOUR_MS + 1,
      folderPath: "C:/photos",
      slot: "treeScan",
      bypassCache: false,
      eligible: true,
      compute,
    });
    expect(computes).toBe(3);
    database.close();
  });

  it("drops the changed folder plus ancestors and descendants", () => {
    const database = openCacheDb();
    const nowMs = 50_000;
    saveFolderAiSummaryCacheSnapshot(database, snapshotRequest("C:/photos", "parent"), POLICY.fingerprint, nowMs);
    saveFolderAiSummaryCacheSnapshot(database, snapshotRequest("C:/photos/trip", "child"), POLICY.fingerprint, nowMs);
    saveFolderAiSummaryCacheSnapshot(database, snapshotRequest("D:/other", "sibling"), POLICY.fingerprint, nowMs);
    invalidateFolderAiSummaryCache(database, ["C:\\photos\\trip"]);
    expect(readFolderAiSummaryCacheSnapshot(database, "C:/photos", POLICY, nowMs)).toBeNull();
    expect(readFolderAiSummaryCacheSnapshot(database, "C:/photos/trip", POLICY, nowMs)).toBeNull();
    expect(readFolderAiSummaryCacheSnapshot(database, "D:/other", POLICY, nowMs)?.coverageDirect).toMatchObject({
      marker: "sibling",
    });
    database.close();
  });
});
