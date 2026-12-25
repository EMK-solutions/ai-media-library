import { describe, expect, it } from "vitest";
import type { WorkStatus } from "../../lib/work-status";
import { combineWorkStatuses, folderScanWorkStatus } from "./summary-card-formatters";

describe("folderScanWorkStatus", () => {
  const complete = {
    loading: false,
    hasQuickScan: true,
    filesCovered: 40545,
    filesMissingFullScan: 0,
    addedChanged: 0,
    scanIsOutdated: false,
  };

  it("is empty while loading and before a quick scan", () => {
    expect(folderScanWorkStatus({ ...complete, loading: true })).toBe("empty");
    expect(folderScanWorkStatus({ ...complete, hasQuickScan: false })).toBe("empty");
  });

  it("is done when every file is scanned, and needs attention when that scan is too old", () => {
    expect(folderScanWorkStatus(complete)).toBe("done");
    expect(folderScanWorkStatus({ ...complete, scanIsOutdated: true })).toBe("attention");
  });

  it("is not started when no file has been fully scanned, also with new files", () => {
    const none = { ...complete, filesCovered: 0, filesMissingFullScan: 100 };
    expect(folderScanWorkStatus(none)).toBe("notStarted");
    expect(folderScanWorkStatus({ ...none, addedChanged: 4 })).toBe("notStarted");
  });

  it("needs attention when files were added or changed", () => {
    expect(folderScanWorkStatus({ ...complete, addedChanged: 1 })).toBe("attention");
  });

  it("is in progress at 98% when 676 of 40545 files still need a scan", () => {
    expect(folderScanWorkStatus({ ...complete, filesCovered: 39869, filesMissingFullScan: 676 })).toBe("inProgress");
  });
});

describe("combineWorkStatuses", () => {
  /** Checks both orders of the two columns. */
  function expectBoth(a: WorkStatus, b: WorkStatus, mode: "balanced" | "worst", expected: WorkStatus): void {
    expect(combineWorkStatuses(a, b, mode)).toBe(expected);
    expect(combineWorkStatuses(b, a, mode)).toBe(expected);
  }

  it("uses the only column that has files", () => {
    expectBoth("done", "empty", "balanced", "done");
    expectBoth("empty", "failed", "worst", "failed");
    expect(combineWorkStatuses("empty", "notStarted", "primary")).toBe("notStarted");
    expect(combineWorkStatuses("empty", "empty", "primary")).toBe("empty");
  });

  it("primary: uses the left column", () => {
    expect(combineWorkStatuses("done", "failed", "primary")).toBe("done");
    expect(combineWorkStatuses("inProgress", "done", "primary")).toBe("inProgress");
  });

  it("worst: failed, not started, in progress, attention, done", () => {
    expectBoth("failed", "notStarted", "worst", "failed");
    expectBoth("notStarted", "inProgress", "worst", "notStarted");
    expectBoth("inProgress", "attention", "worst", "inProgress");
    expectBoth("attention", "done", "worst", "attention");
    expectBoth("done", "done", "worst", "done");
  });

  it("balanced: agrees with equal columns", () => {
    for (const status of ["notStarted", "inProgress", "attention", "failed", "done"] as const) {
      expect(combineWorkStatuses(status, status, "balanced")).toBe(status);
    }
  });

  it("balanced: is not failed when only one column failed completely", () => {
    expectBoth("failed", "done", "balanced", "done");
    expectBoth("failed", "attention", "balanced", "attention");
    expectBoth("attention", "done", "balanced", "attention");
  });

  it("balanced: is in progress until both columns are finished", () => {
    expectBoth("notStarted", "done", "balanced", "inProgress");
    expectBoth("notStarted", "inProgress", "balanced", "inProgress");
    expectBoth("inProgress", "failed", "balanced", "inProgress");
  });
});
