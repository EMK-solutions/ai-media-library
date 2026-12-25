import type { StyleSnapshotEntry } from "./visual-capture";

export interface StyleDifference {
  path: string;
  className: string;
  property: string;
  before: string;
  after: string;
}

/** Elements that differ between two captures of one build. Add the reason with each entry. */
export const UNSTABLE_PATHS: readonly string[] = [];
/** Text that differs between two captures of one build. Add the reason with each entry. */
const UNSTABLE_TEXT: readonly RegExp[] = [
  // The dashboard header shows a relative age that moves on while the capture runs.
  /^Updated (just now|\d+ \w+ ago)$/,
  // Settings shows the data folders, which the E2E fixture creates with a random suffix per run.
  /emk-e2e-(userdata|runtime)-\w{6}/,
];

const DATE_OR_TIME = /\d{4}-\d{2}-\d{2}|\d{2}[./]\d{2}[./]\d{4}|\d{1,2}:\d{2}/;
const COLOR = /\d+,\d+,\d+,\d+(?:\.\d+)?/g;
const NUMBER = /-?\d+(?:\.\d+)?(?:px)?/g;
const PIXEL_TOLERANCE = 0.5;
const COLOR_TOLERANCE = 2;
const ALPHA_TOLERANCE = 0.01;

function premultiply(color: string): number[] {
  const [r = 0, g = 0, b = 0, a = 0] = color.split(",").map(Number);
  return [r * a, g * a, b * a, a];
}

function sameColor(before: string, after: string): boolean {
  const next = premultiply(after);
  return premultiply(before).every(
    (channel, i) => Math.abs(channel - next[i]!) <= (i === 3 ? ALPHA_TOLERANCE : COLOR_TOLERANCE),
  );
}

function sameNumber(before: string, after: string): boolean {
  const tolerance = before.endsWith("px") ? PIXEL_TOLERANCE : ALPHA_TOLERANCE;
  return Math.abs(parseFloat(before) - parseFloat(after)) <= tolerance;
}

/** Compares colors and numbers inside a computed value with tolerance, everything else exactly. */
function sameValue(before: string, after: string): boolean {
  if (before === after) return true;
  const skeleton = (value: string): string => value.replace(COLOR, "C").replace(NUMBER, "N");
  if (skeleton(before) !== skeleton(after)) return false;
  const colorsAfter = after.match(COLOR) ?? [];
  const numbersAfter = after.replace(COLOR, "C").match(NUMBER) ?? [];
  return (
    (before.match(COLOR) ?? []).every((color, i) => sameColor(color, colorsAfter[i]!)) &&
    (before.replace(COLOR, "C").match(NUMBER) ?? []).every((n, i) => sameNumber(n, numbersAfter[i]!))
  );
}

function compareEntry(before: StyleSnapshotEntry, after: StyleSnapshotEntry): StyleDifference[] {
  const differences: StyleDifference[] = [];
  const report = (property: string, from: string, to: string): void => {
    differences.push({ path: before.path, className: after.className, property, before: from, after: to });
  };
  const texts = [before.text, after.text];
  const volatile = texts.some((t) => DATE_OR_TIME.test(t) || UNSTABLE_TEXT.some((p) => p.test(t)));
  if (!volatile) {
    if (before.text !== after.text) report("text", before.text, after.text);
    for (const key of ["x", "y", "width", "height"] as const) {
      if (Math.abs(before.rect[key] - after.rect[key]) > PIXEL_TOLERANCE) {
        report(`rect.${key}`, String(before.rect[key]), String(after.rect[key]));
      }
    }
  }
  for (const property of new Set([...Object.keys(before.styles), ...Object.keys(after.styles)])) {
    const from = before.styles[property] ?? "";
    const to = after.styles[property] ?? "";
    if (!sameValue(from, to)) report(property, from, to);
  }
  return differences;
}

export function diffStyleSnapshots(
  before: StyleSnapshotEntry[],
  after: StyleSnapshotEntry[],
): StyleDifference[] {
  const remaining = new Map(after.map((entry) => [entry.path, entry] as const));
  const differences: StyleDifference[] = [];
  const onlyOneSide = (entry: StyleSnapshotEntry, property: "missing" | "added"): void => {
    differences.push({
      path: entry.path,
      className: entry.className,
      property,
      before: property === "missing" ? entry.text : "",
      after: property === "added" ? entry.text : "",
    });
  };
  for (const entry of before) {
    const match = remaining.get(entry.path);
    remaining.delete(entry.path);
    if (UNSTABLE_PATHS.includes(entry.path)) continue;
    if (match) differences.push(...compareEntry(entry, match));
    else onlyOneSide(entry, "missing");
  }
  for (const entry of remaining.values()) {
    if (!UNSTABLE_PATHS.includes(entry.path)) onlyOneSide(entry, "added");
  }
  return differences;
}
