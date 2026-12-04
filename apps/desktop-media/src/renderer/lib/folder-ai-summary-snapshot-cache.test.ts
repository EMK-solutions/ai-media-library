import { describe, expect, it } from "vitest";
import { clearFolderAiSummaryMemorySnapshots, formatFolderAiSummaryUpdatedAgo, invalidateFolderAiSummaryMemorySnapshots, readFolderAiSummaryMemorySnapshot, writeFolderAiSummaryMemorySnapshot } from "./folder-ai-summary-snapshot-cache";
import type { FolderAiSummaryCacheSnapshot } from "../../shared/ipc";

const POLICY = { ttlHours: 4, fingerprint: "fp" };
const HOUR_MS = 60 * 60 * 1000;

function snapshot(folderPath: string, computedAtMs: number): FolderAiSummaryCacheSnapshot {
  return {
    folderPath,
    computedAtMs,
    fingerprint: "fp",
    overview: {} as FolderAiSummaryCacheSnapshot["overview"],
    treeScan: { hasDirectSubfolders: false, quickScan: null },
    coverageRecursive: {} as FolderAiSummaryCacheSnapshot["coverageRecursive"],
    coverageDirect: {} as FolderAiSummaryCacheSnapshot["coverageDirect"],
  };
}

describe("folder AI summary memory snapshot", () => {
  it("returns a fresh snapshot and misses after expiry or a fingerprint change", () => {
    clearFolderAiSummaryMemorySnapshots();
    writeFolderAiSummaryMemorySnapshot(snapshot("C:\\Photos", 1_000));
    expect(readFolderAiSummaryMemorySnapshot("c:/photos", POLICY, 1_000 + HOUR_MS)?.folderPath).toBe("C:\\Photos");
    expect(readFolderAiSummaryMemorySnapshot("c:/photos", POLICY, 1_000 + 4 * HOUR_MS)).toBeNull();
    expect(readFolderAiSummaryMemorySnapshot("c:/photos", { ...POLICY, fingerprint: "other" }, 2_000)).toBeNull();
  });

  it("drops ancestors and descendants from memory", () => {
    clearFolderAiSummaryMemorySnapshots();
    writeFolderAiSummaryMemorySnapshot(snapshot("C:/photos", 1_000));
    writeFolderAiSummaryMemorySnapshot(snapshot("C:/photos/trip", 1_000));
    writeFolderAiSummaryMemorySnapshot(snapshot("D:/other", 1_000));
    invalidateFolderAiSummaryMemorySnapshots(["C:/photos/trip"]);
    expect(readFolderAiSummaryMemorySnapshot("C:/photos", POLICY, 1_500)).toBeNull();
    expect(readFolderAiSummaryMemorySnapshot("C:/photos/trip", POLICY, 1_500)).toBeNull();
    expect(readFolderAiSummaryMemorySnapshot("D:/other", POLICY, 1_500)?.folderPath).toBe("D:/other");
  });

  it("formats the cache age", () => {
    const now = 10 * 60 * 1000;
    expect(formatFolderAiSummaryUpdatedAgo(now - 10_000, now)).toBe("Updated just now");
    expect(formatFolderAiSummaryUpdatedAgo(now - 90_000, now)).toBe("Updated 2 min ago");
    expect(formatFolderAiSummaryUpdatedAgo(now - 2 * HOUR_MS, now)).toBe("Updated 2 hours ago");
  });
});
