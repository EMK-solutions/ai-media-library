import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderFaceSummaryStreamRowSpec } from "../../src/shared/ipc";
import type { FaceStatsSql } from "./face-stream-cancel-sql";

const queries = vi.hoisted(() => ({
  coverage: vi.fn((_params: unknown) => ({ totalImages: 1 })),
  summary: vi.fn((_params: unknown) => ({ detectedFaces: 2 })),
}));

vi.mock("./folder-face-tab-coverage", () => ({
  getFolderFaceTabCoverage: (params: unknown) => queries.coverage(params),
}));

vi.mock("./folder-face-summary", () => ({
  getFolderFaceSummary: (params: unknown) => queries.summary(params),
}));

import { faceStatsFailureMessage, runFaceTabStats } from "./folder-face-tab-stats-runner";

const database: FaceStatsSql = {
  prepare: () => ({
    get: () => ({}),
    all: () => [],
  }),
};

const direct: FolderFaceSummaryStreamRowSpec = {
  rowId: "selectedDirect",
  folderPath: "C:\\photos",
  name: "",
  recursive: false,
};

const recursive: FolderFaceSummaryStreamRowSpec = {
  rowId: "selectedRecursive",
  folderPath: "C:\\photos",
  name: "",
  recursive: true,
};

describe("runFaceTabStats", () => {
  beforeEach(() => {
    queries.coverage.mockClear();
    queries.summary.mockClear();
  });

  it("emits coverage before the face summary for each row", () => {
    const order: string[] = [];
    queries.coverage.mockImplementation(() => {
      order.push("coverage");
      return { totalImages: 1 };
    });
    queries.summary.mockImplementation(() => {
      order.push("summary");
      return { detectedFaces: 2 };
    });
    const outcome = runFaceTabStats({
      database,
      specs: [direct, recursive],
      includeVideosInFaceCoverage: true,
      isCancelled: () => false,
      onCoverage: () => undefined,
      onSummary: () => undefined,
    });
    expect(outcome).toBe("done");
    expect(order).toEqual(["coverage", "summary", "coverage", "summary"]);
  });

  it("skips the face summary when cancel arrives after coverage", () => {
    let cancelled = false;
    queries.coverage.mockImplementation(() => {
      cancelled = true;
      return { totalImages: 4 };
    });
    const seen: string[] = [];
    const outcome = runFaceTabStats({
      database,
      specs: [direct, recursive],
      includeVideosInFaceCoverage: true,
      isCancelled: () => cancelled,
      onCoverage: (rowId) => {
        seen.push(rowId);
      },
      onSummary: () => {
        seen.push("summary");
      },
    });
    expect(outcome).toBe("cancelled");
    expect(seen).toEqual(["selectedDirect"]);
    expect(queries.summary).not.toHaveBeenCalled();
  });
});

describe("faceStatsFailureMessage", () => {
  it("reports cancelled when the flag is set or the statement aborted", () => {
    expect(faceStatsFailureMessage(new Error("busy"), true)).toBe("cancelled");
    expect(faceStatsFailureMessage(new Error("cancelled"), false)).toBe("cancelled");
    expect(faceStatsFailureMessage(new Error("no such table"), false)).toBe("no such table");
  });
});
