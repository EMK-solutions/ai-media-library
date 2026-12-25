import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { diff, Jimp } from "jimp";
import { findBreakage, type BreakageSignal } from "../e2e/fixtures/visual-breakage";
import type { StyleSnapshotEntry } from "../e2e/fixtures/visual-capture";
import { diffStyleSnapshots, type StyleDifference } from "../e2e/fixtures/visual-diff";

const PIXEL_THRESHOLD = 0.1;
const MAX_CHANGED_PIXEL_SHARE = 0.001;

interface ScreenReport {
  name: string;
  missingFiles: string[];
  sizeChanged: boolean;
  changedPixelShare: number;
  styleDifferences: StyleDifference[];
  breakage: BreakageSignal[];
}

function requiredDir(variable: string): string {
  const value = process.env[variable]?.trim();
  if (!value) throw new Error(`Set ${variable} to an absolute folder path`);
  return value;
}

const beforeDir = requiredDir("EMK_VISUAL_BEFORE_DIR");
const afterDir = requiredDir("EMK_VISUAL_AFTER_DIR");
const diffDir = requiredDir("EMK_VISUAL_DIFF_DIR");

function screenNames(): string[] {
  const names = [beforeDir, afterDir].flatMap((dir) =>
    fs.readdirSync(dir).filter((file) => /\.(png|json)$/.test(file)).map((file) => file.replace(/\.(png|json)$/, "")),
  );
  return [...new Set(names)].sort();
}

function readSnapshot(file: string): StyleSnapshotEntry[] {
  return JSON.parse(fs.readFileSync(file, "utf8")) as StyleSnapshotEntry[];
}

async function compareScreen(name: string): Promise<ScreenReport> {
  const report: ScreenReport = {
    name,
    missingFiles: [beforeDir, afterDir]
      .flatMap((dir) => [path.join(dir, `${name}.png`), path.join(dir, `${name}.json`)])
      .filter((file) => !fs.existsSync(file)),
    sizeChanged: false,
    changedPixelShare: 0,
    styleDifferences: [],
    breakage: [],
  };
  if (report.missingFiles.length > 0) return report;

  const beforeSnapshot = readSnapshot(path.join(beforeDir, `${name}.json`));
  const afterSnapshot = readSnapshot(path.join(afterDir, `${name}.json`));
  report.styleDifferences = diffStyleSnapshots(beforeSnapshot, afterSnapshot);
  report.breakage = findBreakage(beforeSnapshot, afterSnapshot);
  const before = await Jimp.read(path.join(beforeDir, `${name}.png`));
  const after = await Jimp.read(path.join(afterDir, `${name}.png`));
  report.sizeChanged = before.width !== after.width || before.height !== after.height;
  const pixels = diff(before, after, PIXEL_THRESHOLD);
  report.changedPixelShare = pixels.percent;
  await pixels.image.write(path.join(diffDir, `${name}.png`) as `${string}.png`);
  return report;
}

function failed(report: ScreenReport): boolean {
  return (
    report.missingFiles.length > 0 ||
    report.sizeChanged ||
    report.changedPixelShare > MAX_CHANGED_PIXEL_SHARE ||
    report.styleDifferences.length > 0
  );
}

test("captures match", async () => {
  test.setTimeout(600_000);
  fs.mkdirSync(diffDir, { recursive: true });
  const names = screenNames();
  expect(names.length, "no captures found").toBeGreaterThan(0);
  const reports: ScreenReport[] = [];
  for (const name of names) reports.push(await compareScreen(name));
  const writeJson = (file: string, value: unknown): void =>
    fs.writeFileSync(path.join(diffDir, file), `${JSON.stringify(value, null, 2)}\n`);
  writeJson("report.json", reports.map((report) => ({ ...report, breakage: undefined })));
  writeJson("breakage.json", Object.fromEntries(reports.map((r) => [r.name, r.breakage])));

  const summary = reports
    .filter(failed)
    .map(
      (r) =>
        `${r.name}: ${r.styleDifferences.length} style, ${(r.changedPixelShare * 100).toFixed(3)}% pixels, ${r.missingFiles.length} missing files`,
    );
  expect(summary, `Details in ${path.join(diffDir, "report.json")}`).toEqual([]);
});
