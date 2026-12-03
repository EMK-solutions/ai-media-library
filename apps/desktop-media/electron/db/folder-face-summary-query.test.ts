import { beforeEach, describe, expect, it, vi } from "vitest";

const statements = vi.hoisted(() => ({ sql: [] as string[] }));

vi.mock("./client", () => ({
  getDesktopDatabase: () => ({
    prepare: (sql: string) => ({
      get: () => {
        statements.sql.push(sql);
        return {};
      },
      all: () => {
        statements.sql.push(sql);
        return [];
      },
    }),
  }),
}));

vi.mock("./folder-analysis-status", () => ({
  DEFAULT_LIBRARY_ID: "local-default",
}));

import { getFolderFaceSummary } from "./folder-face-summary";

describe("getFolderFaceSummary SQL", () => {
  beforeEach(() => {
    statements.sql.length = 0;
  });

  it("scopes images and videos by media_kind and joins faces instead of a per-video EXISTS", () => {
    getFolderFaceSummary({
      folderPath: "C:\\photos",
      recursive: true,
      includeVideosInFaceSummary: true,
    });
    const combined = statements.sql.join("\n");
    expect(combined).toContain("mi.media_kind = 'image'");
    expect(combined).toContain("mi.media_kind = 'video'");
    expect(combined).not.toContain("lower(mi.filename)");
    expect(combined).not.toContain("EXISTS");
    expect(combined).toContain("INNER JOIN scoped_videos");
    expect(statements.sql.some((sql) => sql.includes("face_stream_cancelled"))).toBe(false);
  });

  it("includes the cancel predicate on each scan when the worker is watching", () => {
    getFolderFaceSummary({
      folderPath: "C:\\photos",
      recursive: false,
      includeVideosInFaceSummary: true,
      watchCancellation: true,
    });
    expect(statements.sql.every((sql) => sql.includes("face_stream_cancelled() = 0"))).toBe(true);
  });
});
