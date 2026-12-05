import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { test, expect } from "../e2e/fixtures/app-fixture";
import { clickSidebarLibraryRoot } from "../e2e/fixtures/desktop-sidebar";
import { mockFolderDialog } from "../e2e/fixtures/mock-dialog";

const configuredDir = process.env.EMK_E2E_SPEECH_VIDEOS_DIR?.trim();
const speechDir = configuredDir && configuredDir.length > 0
  ? configuredDir
  : path.resolve(__dirname, "../../test-assets/e2e-speech-videos");
const expectationsPath = path.join(speechDir, "expectations.json");
const runtimeRoot = process.env.EMK_E2E_REAL_SPEECH_RUNTIME_ROOT?.trim()
  || (process.env.APPDATA
    ? path.join(process.env.APPDATA, "AI Media Library")
    : path.join(os.homedir(), ".emk-desktop-media-e2e-real-speech"));

test.use({
  e2eRuntimeRootPath: runtimeRoot,
  e2eSpeechModelStub: false,
  e2eTextEmbedStub: false,
});

interface SpeechExpectation {
  language?: string;
  contains?: string[];
}

function normalizePhrase(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

async function ensureLocalModel(mainWindow: Page, groupLabel: string): Promise<void> {
  const group = mainWindow.getByRole("group", { name: groupLabel });
  const download = group.getByRole("button", { name: "Download", exact: true });
  if (!(await download.isVisible().catch(() => false))) return;
  await download.click();
  await expect(group.getByText(/is on this computer/)).toBeVisible({ timeout: 1_200_000 });
}

test.describe("Real Whisper speech to text", () => {
  test("transcribes the local speech clips and adds spoken text to search", async ({ electronApp, mainWindow }) => {
    test.skip(!fs.existsSync(expectationsPath), `Missing ${expectationsPath}`);
    const expectations = JSON.parse(fs.readFileSync(expectationsPath, "utf8")) as Record<string, SpeechExpectation>;
    const expectedNames = Object.keys(expectations);
    const missingExpected = expectedNames.filter((name) => !fs.existsSync(path.join(speechDir, name)));
    test.skip(missingExpected.length > 0, `Missing speech clips: ${missingExpected.join(", ")}`);
    const clips = fs.readdirSync(speechDir).filter((name) => name.toLowerCase().endsWith(".mp4"));
    test.skip(clips.length === 0, `No speech clips in ${speechDir}`);

    await mainWindow.getByRole("navigation").getByText("Settings", { exact: true }).click();
    await mainWindow.getByText("Video speech to text", { exact: true }).click();
    const speechOption = mainWindow.getByRole("checkbox", { name: /Enable video speech to text/i });
    if (!(await speechOption.isChecked())) await speechOption.click();
    const embedOption = mainWindow.getByRole("checkbox", { name: /Text embedding for AI search/i });
    await expect(embedOption).toBeEnabled();
    if (!(await embedOption.isChecked())) await embedOption.click();
    await ensureLocalModel(mainWindow, "Whisper large-v3-turbo");
    await ensureLocalModel(mainWindow, "Qwen3-Embedding-0.6B");
    await expect(mainWindow.locator("#speech-language")).toHaveValue("auto");

    await mainWindow.getByRole("navigation").getByText("Folders", { exact: true }).click();
    await mockFolderDialog(electronApp, speechDir);
    await mainWindow.getByRole("button", { name: "Add library folder" }).click();
    await clickSidebarLibraryRoot(mainWindow, speechDir);
    const folderButton = mainWindow.getByRole("complementary").getByRole("button", { name: path.normalize(speechDir), exact: true });
    await folderButton.click({ button: "right" });
    await mainWindow
      .locator("[data-sidebar-tree-menu]")
      .getByRole("button", { name: "AI analysis dashboard", exact: true })
      .click();
    await expect(mainWindow.getByRole("heading", { name: "Video speech to text" })).toBeVisible({ timeout: 30_000 });
    const collapse = mainWindow.getByRole("button", { name: "Collapse background operations panel" });
    if (await collapse.isVisible().catch(() => false)) await collapse.click();
    await mainWindow.getByRole("button", { name: "Run Video speech to text" }).click();

    const clipPaths = clips.map((name) => path.join(speechDir, name));
    await expect.poll(async () => {
      return mainWindow.evaluate(async (paths) => {
        const rows = await window.desktopApi.getMediaItemsByPaths(paths);
        return paths.every((filePath) => {
          const speech = rows[filePath]?.aiMetadata as { speech_analysis?: { text?: string } } | null;
          return typeof speech?.speech_analysis?.text === "string";
        });
      }, clipPaths);
    }, { timeout: 3_000_000 }).toBe(true);

    const transcripts = await mainWindow.evaluate(async (paths) => {
      const rows = await window.desktopApi.getMediaItemsByPaths(paths);
      return Object.fromEntries(paths.map((filePath) => {
        const speech = rows[filePath]?.aiMetadata as {
          speech_analysis?: { text?: string; language?: string | null; has_speech?: boolean };
        } | null;
        return [filePath, speech?.speech_analysis ?? { text: "", language: null, has_speech: false }];
      }));
    }, clipPaths) as Record<string, { text?: string; language?: string | null; has_speech?: boolean }>;

    for (const name of clips) {
      const result = transcripts[path.join(speechDir, name)];
      const transcript = normalizePhrase(result?.text ?? "");
      const expected = expectations[name];
      if (!expected) continue;
      if (expected.language) expect(result?.language, name).toBe(expected.language);
      for (const phrase of expected.contains ?? []) {
        expect(transcript, name).toContain(normalizePhrase(phrase));
      }
    }

    await expect.poll(async () => {
      return mainWindow.evaluate(async (input: { folderPath: string; clipCount: number }) => {
        const coverage = await window.desktopApi.getFolderAiCoverage(input.folderPath, true, ["speech"], true);
        const speech = coverage.speech;
        const voiced = Math.max(0, speech.doneCount - (speech.videosWithoutVoiceCount ?? 0));
        const missing = speech.speechMissingSearchCount ?? 0;
        return speech.doneCount === input.clipCount
          && speech.failedCount === 0
          && voiced > 0
          && missing === 0;
      }, { folderPath: speechDir, clipCount: clips.length });
    }, { timeout: 600_000 }).toBe(true);

    const voiced = Object.values(transcripts).filter((row) => row.has_speech && (row.text ?? "").trim().length > 0);
    expect(voiced.length).toBeGreaterThan(0);
  });
});
