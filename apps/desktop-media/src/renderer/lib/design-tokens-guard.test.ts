import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_DIR = path.resolve(__dirname, "../../../../..");
const RENDERER = "apps/desktop-media/src/renderer";
const VIEWER = "packages/media-viewer/src";
/** Keeps the look from before the redesign, because the user can still choose it. */
const CLASSIC_DASHBOARD = `${RENDERER}/components/folder-ai-summary-classic/`;

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const COLOR_UTILITY =
  "bg|text|border|ring|outline|fill|stroke|from|via|to|accent|caret|decoration|divide|shadow|placeholder";

const COLOR_NAME = "white|black|red|green|blue|yellow|orange|purple|pink|brown|gray|grey|silver|gold|navy|teal|cyan|magenta";
/** `color`, `backgroundColor`, `border-left`, `boxShadow`, `fill` and the like. */
const COLOR_PROPERTY = "color|\\w*Color|background[\\w-]*|border[\\w-]*|outline|fill|stroke|box-?shadow|text-?shadow";

const RULES = {
  "fixed color":
    /(?<!&)#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b|\b(?:rgb|hsl)a?\(\s*(?:var\(\s*--[\w-]+\s*,\s*)?[\d.]|\boklch\(/i,
  "named color": new RegExp(
    `(?<![\\w-])(?:${COLOR_PROPERTY})["']?\\s*(?::|=\\{?)\\s*(?:["'\`][^"'\`]*|[^"'\`;,{}()]*)(?<![\\w-])(?:${COLOR_NAME})(?![\\w-])`,
    "i",
  ),
  "palette class": new RegExp(
    `\\b[a-z]+-(?:${PALETTE})-(?:50|[1-9]00|950)\\b|\\b(?:${COLOR_UTILITY})-(?:[xytrblse]-|offset-)?(?:white|black)\\b`,
  ),
  "old search color": /\bai-search-(?:panel|control|border|text|muted|accent)\b/,
  "removed focus mark": /\boutline-hidden\b|\bfocus(?:-visible|-within)?:!?(?:outline-none|ring-0)\b/,
  "one-off text size": /\btext-\[[\d.]+(?:px|r?em)\]/,
  "bg-primary": /\bbg-primary(?![\w-])/,
} as const;

type Rule = keyof typeof RULES;

interface Exception {
  file: string;
  rule: Rule;
  /** What is allowed. Anything else in the file still fails. */
  allowed: RegExp;
  reason: string;
}

const EXCEPTIONS: readonly Exception[] = [
  {
    file: `${VIEWER}/face-bounding-box-overlay.tsx`,
    rule: "fixed color",
    allowed: /rgba\((?:59,130,246|147,197,253|250,204,21|253,224,71),[\d.]+\)|#1e3a8a/g,
    reason: "Blue and yellow boxes mark a face on any photo.",
  },
  {
    file: `${VIEWER}/grid/media-item-star-rating.tsx`,
    rule: "fixed color",
    allowed: /#fbbf24|rgba\(251, 191, 36, 0\.5\)/g,
    reason: "The yellow of the rating stars.",
  },
  {
    file: `${VIEWER}/swiper-viewer.css`,
    rule: "fixed color",
    allowed: /#020617/g,
    reason: "Photo background on TV browsers without CSS variables.",
  },
  {
    file: `${RENDERER}/styles.css`,
    rule: "fixed color",
    allowed: /--color-overlay: hsl\(0 0% 0% \/ 0\.6\)/g,
    reason: "Defines the token for the shade behind dialogs.",
  },
  {
    file: `${RENDERER}/components/ui/button-class.ts`,
    rule: "bg-primary",
    allowed: /bg-primary/g,
    reason: "The main button.",
  },
  {
    file: `${VIEWER}/ui-classes.ts`,
    rule: "bg-primary",
    allowed: /bg-primary/g,
    reason: "Copy of the main button, because the package cannot import from the app.",
  },
  {
    file: `${RENDERER}/components/ui/input.tsx`,
    rule: "bg-primary",
    allowed: /selection:bg-primary/g,
    reason: "Marked text in a field, not a surface.",
  },
];

/** `var(--name, fallback)`: the TV page shows the shared viewer without the app's variables. */
const VARIABLE_FALLBACK = /(var\(\s*--[\w-]+)\s*,(?:[^()]|\([^()]*\))*\)/g;

function findViolations(file: string, content: string): string[] {
  const isViewer = file.startsWith(`${VIEWER}/`);
  return content.split(/\r?\n/).flatMap((line, index) =>
    (Object.keys(RULES) as Rule[]).flatMap((rule) => {
      const checked = EXCEPTIONS.filter((entry) => entry.file === file && entry.rule === rule).reduce(
        (text, entry) => text.replace(entry.allowed, ""),
        isViewer ? line.replace(VARIABLE_FALLBACK, "$1)") : line,
      );
      const match = RULES[rule].exec(checked);
      return match ? [`${file}:${index + 1} ${rule}: ${match[0]}`] : [];
    }),
  );
}

function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(REPO_DIR, dir), { recursive: true, encoding: "utf8" })
    .map((name) => `${dir}/${name.replaceAll("\\", "/")}`)
    .filter((file) => /\.(?:tsx?|css)$/.test(file))
    .filter((file) => !/\.test\.tsx?$|\/__tests__\//.test(file) && !file.startsWith(CLASSIC_DASHBOARD));
}

const read = (file: string): string => readFileSync(path.join(REPO_DIR, file), "utf8");

/** Colors and sizes come from the theme in `styles.css`. Rules: `apps/desktop-media/AGENTS.md`, Styling. */
describe("design tokens guard", () => {
  it.each([RENDERER, VIEWER])("finds no fixed colors or old classes in %s", (dir) => {
    const files = sourceFiles(dir);
    expect(files.length).toBeGreaterThan(20);
    expect(files.flatMap((file) => findViolations(file, read(file)))).toEqual([]);
  });

  it.each(EXCEPTIONS)("still needs the exception for $rule in $file", ({ file, allowed }) => {
    expect(read(file).match(allowed)).not.toBeNull();
  });

  it.each<[Rule, string]>([
    ["fixed color", `color: "#1e2a40"`],
    ["fixed color", `border: "1px solid #fff"`],
    ["fixed color", "bg-[#151d2e]"],
    ["fixed color", "background: rgba(0, 0, 0, 0.5);"],
    ["fixed color", "color: hsl(220 5% 10%);"],
    ["fixed color", "color: hsl(var(--card, 0 0% 4%));"],
    ["palette class", "hover:bg-slate-700/50"],
    ["palette class", "border-l-amber-500"],
    ["palette class", "text-white"],
    ["palette class", "bg-black/60"],
    ["old search color", "bg-ai-search-panel"],
    ["fixed color", "background: oklch(0.7 0.1 250);"],
    ["named color", `style={{ color: "white" }}`],
    ["named color", `borderBottom: "1px solid black",`],
    ["named color", `<path fill="red" />`],
    ["named color", "background-color: white;"],
    ["removed focus mark", "focus:outline-hidden"],
    ["removed focus mark", "focus:outline-none"],
    ["removed focus mark", "focus-visible:outline-none"],
    ["removed focus mark", "focus:ring-0"],
    ["one-off text size", "text-[13px]"],
    ["one-off text size", "text-[0.8rem]"],
    ["bg-primary", "bg-primary/10"],
  ])("reports %s for %s", (rule, line) => {
    const violations = findViolations(`${RENDERER}/App.tsx`, `\n${line}`);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain(`App.tsx:2 ${rule}: `);
  });

  it.each([
    "bg-card text-foreground border-primary text-xs text-primary-foreground",
    "color: hsl(var(--highlight) / 0.14);",
    "<span>&#8230;</span>",
    `whiteSpace: "nowrap", fill: "currentColor", background: "transparent"`,
    `const color = status === "red" ? "text-destructive" : "text-warning";`,
    `tabIndex={-1} className="outline-none focus-visible:-outline-offset-2"`,
    `import { passesAiImageSearchSimilarityGate } from "../lib/ai-search-similarity-gate";`,
    "whitespace-nowrap text-[var(--size)]",
  ])("accepts %s", (line) => {
    expect(findViolations(`${RENDERER}/App.tsx`, line)).toEqual([]);
  });

  it("allows fixed colors in the viewer only as a fallback of a variable", () => {
    const file = `${VIEWER}/viewer-styles.ts`;
    expect(findViolations(file, `"1px solid hsl(var(--border, 215 20% 65% / 0.4))", "var(--x, rgba(0, 0, 0, 0.5))"`)).toEqual([]);
    expect(findViolations(file, `"hsl(var(--border, 215 20% 65%))", "#151d2e"`)).toEqual([
      `${file}:1 fixed color: #151d2e`,
    ]);
  });
});
