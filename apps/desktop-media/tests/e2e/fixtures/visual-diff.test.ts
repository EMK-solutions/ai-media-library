import { describe, expect, it } from "vitest";
import { findBreakage } from "./visual-breakage";
import type { StyleSnapshotEntry } from "./visual-capture";
import { diffStyleSnapshots } from "./visual-diff";

function entry(overrides: Partial<StyleSnapshotEntry> = {}): StyleSnapshotEntry {
  return {
    path: "body>div:nth-child(1)",
    className: "box",
    text: "Label",
    rect: { x: 10, y: 20, width: 100, height: 40 },
    styles: { color: "10,20,30,1", "padding-top": "8px", opacity: "1" },
    ...overrides,
  };
}

function properties(before: StyleSnapshotEntry, after: StyleSnapshotEntry): string[] {
  return diffStyleSnapshots([before], [after]).map((difference) => difference.property);
}

describe("diffStyleSnapshots", () => {
  it("returns no difference for equal snapshots", () => {
    expect(diffStyleSnapshots([entry()], [entry()])).toEqual([]);
  });

  it("ignores 0.4px and reports 0.6px", () => {
    const moved = (x: number, padding: string): StyleSnapshotEntry =>
      entry({
        rect: { x, y: 20, width: 100, height: 40 },
        styles: { ...entry().styles, "padding-top": padding },
      });
    expect(properties(entry(), moved(10.4, "8.4px"))).toEqual([]);
    expect(properties(entry(), moved(10.6, "8.6px"))).toEqual(["rect.x", "padding-top"]);
  });

  it("does not apply the pixel tolerance to opacity", () => {
    const after = entry({ styles: { ...entry().styles, opacity: "0.55" } });
    expect(properties(entry(), after)).toEqual(["opacity"]);
  });

  it("ignores a color off by 2 and reports one off by 3", () => {
    const colored = (color: string): StyleSnapshotEntry =>
      entry({ styles: { ...entry().styles, color } });
    expect(properties(entry(), colored("12,20,30,1"))).toEqual([]);
    expect(properties(entry(), colored("13,20,30,1"))).toEqual(["color"]);
  });

  it("compares low-alpha colors by their premultiplied value", () => {
    const colored = (color: string): StyleSnapshotEntry => entry({ styles: { color } });
    expect(properties(colored("255,0,0,0.004"), colored("0,255,0,0.004"))).toEqual([]);
  });

  it("compares colors and lengths inside a shadow", () => {
    const shadowed = (value: string): StyleSnapshotEntry => entry({ styles: { "box-shadow": value } });
    const before = shadowed("0,0,0,0.102 0px 1px 2px 0px");
    expect(properties(before, shadowed("1,0,0,0.102 0px 1.4px 2px 0px"))).toEqual([]);
    expect(properties(before, shadowed("0,0,0,0.102 0px 2px 2px 0px"))).toEqual(["box-shadow"]);
    expect(properties(before, shadowed("none"))).toEqual(["box-shadow"]);
  });

  it("reports missing and added entries", () => {
    const other = entry({ path: "body>div:nth-child(2)" });
    expect(diffStyleSnapshots([entry()], [other]).map((d) => [d.path, d.property])).toEqual([
      ["body>div:nth-child(1)", "missing"],
      ["body>div:nth-child(2)", "added"],
    ]);
  });

  it("ignores rect and text of an entry with a date, but not its color", () => {
    const before = entry({ text: "Scanned 2026-12-25" });
    const after = entry({
      text: "Scanned 2026-12-26",
      rect: { x: 10, y: 20, width: 140, height: 40 },
      styles: { ...entry().styles, color: "200,20,30,1" },
    });
    expect(properties(before, after)).toEqual(["color"]);
  });
});

function sibling(index: number, rect: Partial<StyleSnapshotEntry["rect"]> = {}): StyleSnapshotEntry {
  return entry({
    path: `body>div:nth-child(1)>p:nth-child(${index})`,
    rect: { x: 0, y: 0, width: 100, height: 20, ...rect },
  });
}

function kinds(before: StyleSnapshotEntry[], after: StyleSnapshotEntry[]): string[] {
  return findBreakage(before, after).map((found) => found.kind);
}

describe("findBreakage", () => {
  it("reports a missing element, but not an added one", () => {
    expect(kinds([sibling(1)], [])).toEqual(["missing"]);
    expect(kinds([], [sibling(1)])).toEqual([]);
  });

  it("reports a gap that lost more than half, with the second sibling", () => {
    const before = [sibling(1), sibling(2, { y: 32 })];
    expect(findBreakage(before, [sibling(1), sibling(2, { y: 25 })])).toEqual([
      { kind: "lost-gap", path: before[1]!.path, className: "box", before: "12", after: "5" },
    ]);
  });

  it("does not report a gap that shrinks from 12px to 8px", () => {
    const before = [sibling(1), sibling(2, { y: 32 })];
    expect(kinds(before, [sibling(1), sibling(2, { y: 28 })])).toEqual([]);
  });

  it("does not count siblings next to each other as a lost gap", () => {
    const before = [sibling(1), sibling(2, { x: 112, y: 30 })];
    expect(kinds(before, [sibling(1), sibling(2, { x: 112, y: 20 })])).toEqual([]);
  });

  it("reports a new overlap", () => {
    const before = [sibling(1), sibling(2, { x: 100 })];
    expect(kinds(before, [sibling(1), sibling(2, { x: 90 })])).toEqual(["overlap"]);
    expect(kinds(before, [sibling(1), sibling(2, { x: 99 })])).toEqual([]);
  });

  it("does not report an element that overlapped before", () => {
    const before = [sibling(1), sibling(2, { x: 50 })];
    expect(kinds(before, [sibling(1), sibling(2, { x: 40 })])).toEqual([]);
  });

  it("reports a size change over both 8px and 20%", () => {
    expect(kinds([sibling(1)], [sibling(1, { height: 30 })])).toEqual(["size"]);
    expect(kinds([sibling(1)], [sibling(1, { height: 27 })])).toEqual([]);
    expect(kinds([sibling(1)], [sibling(1, { width: 115 })])).toEqual([]);
  });
});
