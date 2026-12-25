import type { StyleSnapshotEntry } from "./visual-capture";
import { UNSTABLE_PATHS } from "./visual-diff";

export interface BreakageSignal {
  kind: "missing" | "lost-gap" | "overlap" | "size";
  path: string;
  className: string;
  before: string;
  after: string;
}

type Rect = StyleSnapshotEntry["rect"];

interface Pair {
  before: StyleSnapshotEntry;
  after: StyleSnapshotEntry;
}

const MIN_GAP = 4;
const MIN_OVERLAP = 1;
const MIN_SIZE_CHANGE = 8;
const MIN_SIZE_SHARE = 0.2;

const parentOf = (path: string): string => path.slice(0, path.lastIndexOf(">"));
const childIndex = (path: string): number => Number(/:nth-child\((\d+)\)$/.exec(path)?.[1] ?? 0);

function signal(
  kind: BreakageSignal["kind"],
  entry: StyleSnapshotEntry,
  before: string | number,
  after: string | number,
): BreakageSignal {
  const round = (value: string | number): string =>
    typeof value === "number" ? String(Math.round(value * 100) / 100) : value;
  return { kind, path: entry.path, className: entry.className, before: round(before), after: round(after) };
}

function sharedLength(startA: number, sizeA: number, startB: number, sizeB: number): number {
  return Math.min(startA + sizeA, startB + sizeB) - Math.max(startA, startB);
}

/** Depth of the intersection: the smaller of the shared width and the shared height. */
function overlapDepth(a: Rect, b: Rect): number {
  return Math.min(sharedLength(a.x, a.width, b.x, b.width), sharedLength(a.y, a.height, b.y, b.height));
}

const verticalGap = (upper: Rect, lower: Rect): number => lower.y - (upper.y + upper.height);

function lostGap(first: Pair, second: Pair): BreakageSignal[] {
  const [a, b] = [first.before.rect, second.before.rect];
  const stacked = sharedLength(a.x, a.width, b.x, b.width) > 0;
  const gap = verticalGap(a, b);
  const left = verticalGap(first.after.rect, second.after.rect);
  if (!stacked || gap < MIN_GAP || left >= gap / 2) return [];
  return [signal("lost-gap", second.after, gap, left)];
}

function newOverlap(first: Pair, second: Pair): BreakageSignal[] {
  const was = overlapDepth(first.before.rect, second.before.rect);
  const is = overlapDepth(first.after.rect, second.after.rect);
  if (was > MIN_OVERLAP || is <= MIN_OVERLAP) return [];
  return [signal("overlap", second.after, Math.max(was, 0), is)];
}

function sizeChanges({ before, after }: Pair): BreakageSignal[] {
  return (["width", "height"] as const).flatMap((side) => {
    const from = before.rect[side];
    const change = Math.abs(after.rect[side] - from);
    if (change <= MIN_SIZE_CHANGE || change <= from * MIN_SIZE_SHARE) return [];
    return [signal("size", after, from, after.rect[side])];
  });
}

/** Picks the differences that point to a broken layout rather than a changed look. */
export function findBreakage(
  before: StyleSnapshotEntry[],
  after: StyleSnapshotEntry[],
): BreakageSignal[] {
  const afterByPath = new Map(after.map((entry) => [entry.path, entry] as const));
  const signals: BreakageSignal[] = [];
  const families = new Map<string, Pair[]>();
  for (const entry of before) {
    if (UNSTABLE_PATHS.includes(entry.path)) continue;
    const match = afterByPath.get(entry.path);
    if (!match) {
      signals.push(signal("missing", entry, entry.text, ""));
      continue;
    }
    const pair = { before: entry, after: match };
    signals.push(...sizeChanges(pair));
    const siblings = families.get(parentOf(entry.path)) ?? [];
    families.set(parentOf(entry.path), [...siblings, pair]);
  }
  for (const siblings of families.values()) {
    siblings.sort((a, b) => childIndex(a.before.path) - childIndex(b.before.path));
    siblings.forEach((second, i) => {
      if (i > 0) signals.push(...lostGap(siblings[i - 1]!, second));
      for (const first of siblings.slice(0, i)) signals.push(...newOverlap(first, second));
    });
  }
  return signals;
}
