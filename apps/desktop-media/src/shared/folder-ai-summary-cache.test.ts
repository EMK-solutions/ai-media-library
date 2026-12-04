import { describe, expect, it } from "vitest";
import {
  buildFolderAiSummaryCacheFingerprint,
  folderAiSummaryCachePathAffected,
  isFolderAiSummaryCacheFresh,
  sanitizeFolderAiSummaryCacheTtlHours,
} from "./folder-ai-summary-cache";

const HOUR_MS = 60 * 60 * 1000;

describe("folder AI summary cache policy", () => {
  it("keeps a snapshot inside the TTL and drops it after", () => {
    const computedAt = 1_000_000;
    expect(isFolderAiSummaryCacheFresh(computedAt, 4, computedAt + 4 * HOUR_MS - 1)).toBe(true);
    expect(isFolderAiSummaryCacheFresh(computedAt, 4, computedAt + 4 * HOUR_MS)).toBe(false);
  });

  it("never hits when reuse is turned off", () => {
    expect(isFolderAiSummaryCacheFresh(Date.now(), 0, Date.now())).toBe(false);
  });

  it("changes the fingerprint when a query setting changes", () => {
    const base = {
      markFolderScanOutdatedAfterDays: 30,
      minRotationConfidenceThreshold: 0.9,
      includeVideosInFaceCoverage: true,
      quickScanMovedFileMatchMode: "name-size",
    };
    expect(buildFolderAiSummaryCacheFingerprint(base)).not.toBe(
      buildFolderAiSummaryCacheFingerprint({ ...base, includeVideosInFaceCoverage: false }),
    );
  });

  it("accepts the supported reuse periods and falls back to 4 hours", () => {
    expect(sanitizeFolderAiSummaryCacheTtlHours(24)).toBe(24);
    expect(sanitizeFolderAiSummaryCacheTtlHours(0)).toBe(0);
    expect(sanitizeFolderAiSummaryCacheTtlHours(3)).toBe(4);
    expect(sanitizeFolderAiSummaryCacheTtlHours("4")).toBe(4);
  });

  it("treats ancestors and descendants as affected, not siblings", () => {
    expect(folderAiSummaryCachePathAffected("C:\\Photos", "C:/photos/trip")).toBe(true);
    expect(folderAiSummaryCachePathAffected("C:/photos/trip/day", "C:\\Photos")).toBe(true);
    expect(folderAiSummaryCachePathAffected("C:/photos/trip", "C:/photos/trip")).toBe(true);
    expect(folderAiSummaryCachePathAffected("D:/other", "C:/photos")).toBe(false);
  });
});
