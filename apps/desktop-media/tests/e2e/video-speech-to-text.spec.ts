import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/app-fixture";
import { clickSidebarLibraryRoot, mainDesktopSidebar } from "./fixtures/desktop-sidebar";
import { mockFolderDialog } from "./fixtures/mock-dialog";

test.use({ e2eSpeechModelStub: true, e2eTextEmbedStub: true, e2eTextEmbedCached: true });

interface SpeechProbe {
  text?: string;
  segments?: Array<{ words?: Array<{ text: string; filler?: boolean }> }>;
  silence_spans?: unknown[];
}

async function openSpeechSettings(mainWindow: Page): Promise<void> {
  await mainWindow.getByRole("navigation").getByText("Settings", { exact: true }).click();
  await mainWindow.getByText("Video speech to text", { exact: true }).click();
}

async function collapseBackgroundOperations(mainWindow: Page): Promise<void> {
  const collapse = mainWindow.getByRole("button", { name: "Collapse background operations panel" });
  if (await collapse.isVisible().catch(() => false)) {
    await collapse.click();
  }
}

async function openFolderSummary(mainWindow: Page, folder: string): Promise<void> {
  await mainWindow.keyboard.press("Escape");
  const toolbarSummary = mainWindow.getByRole("button", { name: "Open folder analysis summary" });
  if (await toolbarSummary.isVisible().catch(() => false)) {
    await toolbarSummary.click();
  } else {
    const normalized = path.normalize(folder);
    const byPath = mainDesktopSidebar(mainWindow).getByRole("button", { name: normalized, exact: true });
    const folderButton = (await byPath.count()) > 0
      ? byPath
      : mainDesktopSidebar(mainWindow).getByRole("button", { name: path.basename(folder), exact: true });
    await folderButton.click({ button: "right" });
    await mainWindow
      .locator("[data-sidebar-tree-menu]")
      .getByRole("menuitem", { name: "Dashboard", exact: true })
      .click();
  }
  await expect(mainWindow.getByRole("heading", { name: /analysis summary/i })).toBeVisible({ timeout: 20_000 });
}

async function playSpeechFromFolderMenu(mainWindow: Page, folder: string): Promise<void> {
  const normalized = path.normalize(folder);
  const byPath = mainDesktopSidebar(mainWindow).getByRole("button", { name: normalized, exact: true });
  const folderButton = (await byPath.count()) > 0
    ? byPath
    : mainDesktopSidebar(mainWindow).getByRole("button", { name: path.basename(folder), exact: true });
  await folderButton.click({ button: "right" });
  const folderMenu = mainWindow.locator("[data-sidebar-tree-menu]");
  await folderMenu.getByRole("menuitem", { name: "AI analysis", exact: true }).click();
  await folderMenu.getByRole("menuitem", { name: "Video speech to text", exact: true }).click();
  await folderMenu.getByRole("menuitem", { name: "Start", exact: true }).click();
}

async function enableSpeechModel(mainWindow: Page): Promise<void> {
  await openSpeechSettings(mainWindow);
  const checkbox = mainWindow.getByRole("checkbox", { name: /Enable video speech to text/i });
  if (!(await checkbox.isChecked())) await checkbox.click();
  await expect(checkbox).toBeChecked();
  await mainWindow.getByRole("group", { name: "Whisper large-v3-turbo" }).getByRole("button", { name: "Download", exact: true }).click();
  const queue = mainWindow.getByLabel("Pipeline queue");
  await expect(queue).toContainText("Completed (1)", { timeout: 20_000 });
  await queue.getByRole("button", { name: /Completed/ }).click();
  await expect(
    mainWindow.getByRole("heading", { name: "AI model download - Video speech (Whisper large-v3-turbo)" }),
  ).toBeVisible();
}

test.describe("Video speech model download", () => {
  test("turning the option on does not download the model", async ({ mainWindow }) => {
    await openSpeechSettings(mainWindow);
    const checkbox = mainWindow.getByRole("checkbox", { name: /Enable video speech to text/i });
    const speech = mainWindow.getByRole("group", { name: "Whisper large-v3-turbo" });
    await expect(checkbox).not.toBeChecked();
    await expect(mainWindow.locator("#speech-language")).toHaveValue("auto");
    await expect(speech).toContainText("Whisper large-v3-turbo is not downloaded yet");
    await checkbox.click();
    await expect(checkbox).toBeChecked();
    await expect(mainWindow.getByText("Download speech model?", { exact: true })).toHaveCount(0);
    await expect(mainWindow.getByRole("heading", { name: /AI model download/ })).toHaveCount(0);
    await checkbox.click();
    await expect(checkbox).not.toBeChecked();
  });

  test("confirming download reports downloading then ready", async ({ mainWindow }) => {
    await mainWindow.evaluate(() => {
      // @ts-expect-error test probe
      window.__speechPhases = [];
      // @ts-expect-error test probe
      window.__speechUnsub = window.desktopApi.pipelines.onJobProgress((event) => {
        if (event.pipelineId !== "speech-model-init") return;
        // @ts-expect-error test probe
        window.__speechPhases.push(event.progress.phase);
      });
    });
    try {
      await enableSpeechModel(mainWindow);
      const phases = await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        return (window.__speechPhases ?? []) as string[];
      });
      expect(phases).toContain("downloading");
      expect(phases).toContain("ready");
    } finally {
      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__speechUnsub?.();
      });
    }
  });
});

test.describe("Video speech model local copy", () => {
  test.use({ e2eSpeechModelCached: true });

  test("shows the local copy and can download it again", async ({ mainWindow }) => {
    await openSpeechSettings(mainWindow);
    const speech = mainWindow.getByRole("group", { name: "Whisper large-v3-turbo" });
    const checkbox = mainWindow.getByRole("checkbox", { name: /Enable video speech to text/i });
    await expect(speech).toContainText("Whisper large-v3-turbo is on this computer.");
    await expect(speech.getByRole("button", { name: "Download again", exact: true })).toBeVisible();
    await expect(speech.getByRole("button", { name: "Delete local copy", exact: true })).toBeVisible();
    await checkbox.click();
    await expect(checkbox).toBeChecked();
    await expect(mainWindow.getByText("Use local speech model?", { exact: true })).toHaveCount(0);
    await speech.getByRole("button", { name: "Download again", exact: true }).click();
    const queue = mainWindow.getByLabel("Pipeline queue");
    await expect(queue).toContainText("Completed (1)", { timeout: 20_000 });
    await queue.getByRole("button", { name: /Completed/ }).click();
    await expect(
      mainWindow.getByRole("heading", { name: "AI model download - Video speech (Whisper large-v3-turbo)" }),
    ).toBeVisible();
    await expect(checkbox).toBeChecked();
  });

  test("delete local copy keeps the option on and offers download", async ({ mainWindow }) => {
    await openSpeechSettings(mainWindow);
    const speech = mainWindow.getByRole("group", { name: "Whisper large-v3-turbo" });
    const checkbox = mainWindow.getByRole("checkbox", { name: /Enable video speech to text/i });
    await checkbox.click();
    await speech.getByRole("button", { name: "Delete local copy", exact: true }).click();
    await expect(speech).toContainText("Whisper large-v3-turbo is not downloaded yet");
    await expect(speech.getByRole("button", { name: "Download", exact: true })).toBeVisible();
    await expect(speech.getByRole("button", { name: "Delete local copy", exact: true })).toHaveCount(0);
    await expect(checkbox).toBeChecked();
  });
});

test.describe("Text embedding model local copy", () => {
  test("follows video speech and still lets you delete the model", async ({ mainWindow }) => {
    await openSpeechSettings(mainWindow);
    const text = mainWindow.getByRole("group", { name: "Qwen3-Embedding-0.6B" });
    const speech = mainWindow.getByRole("checkbox", { name: /Enable video speech to text/i });
    const embedding = mainWindow.getByRole("checkbox", { name: /Text embedding for AI search/i });
    await expect(speech).not.toBeChecked();
    await expect(embedding).toBeDisabled();
    await expect(embedding).not.toBeChecked();
    await expect(text.getByRole("button", { name: "Delete local copy", exact: true })).toBeEnabled();

    await speech.click();
    await expect(embedding).toBeEnabled();
    await expect(embedding).toBeChecked();
    await text.getByRole("button", { name: "Delete local copy", exact: true }).click();
    await expect(text).toContainText("Qwen3-Embedding-0.6B is not downloaded yet");
    await expect(text.getByRole("button", { name: "Download", exact: true })).toBeEnabled();
    await expect(embedding).toBeChecked();

    await speech.click();
    await expect(speech).not.toBeChecked();
    await expect(embedding).toBeDisabled();
    await expect(embedding).not.toBeChecked();
    await expect(text.getByRole("button", { name: "Download", exact: true })).toBeEnabled();
  });
});

test.describe("Play asks again after the text model is deleted", () => {
  test.use({ e2eSpeechModelCached: true });

  test("folder Play asks only for the missing text model while the dashboard card stays hidden", async ({ electronApp, mainWindow }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-text-missing-"));
    fs.writeFileSync(path.join(folder, "clip.mp4"), "video");
    await mainWindow.evaluate(() => {
      // @ts-expect-error test probe
      window.__speechDownloadIds = [];
      // @ts-expect-error test probe
      window.__speechDownloadUnsub = window.desktopApi.pipelines.onJobProgress((event) => {
        // @ts-expect-error test probe
        window.__speechDownloadIds.push(event.pipelineId);
      });
    });
    try {
      await openSpeechSettings(mainWindow);
      const text = mainWindow.getByRole("group", { name: "Qwen3-Embedding-0.6B" });
      await text.getByRole("button", { name: "Delete local copy", exact: true }).click();
      await expect(text).toContainText("Qwen3-Embedding-0.6B is not downloaded yet");

      await mainWindow.getByRole("navigation").getByText("Folders", { exact: true }).click();
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await expect(mainWindow.getByRole("heading", { name: "Video speech to text" })).toHaveCount(0);
      await playSpeechFromFolderMenu(mainWindow, folder);
      const dialog = mainWindow.getByRole("dialog", { name: "Download models for video speech?" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("Search embedding", { exact: true })).toBeVisible();
      await expect(dialog.getByText("Speech to text", { exact: true })).toHaveCount(0);
      await expect(dialog.getByRole("checkbox", { name: "Skip search embedding" })).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: "Continue", exact: true })).toHaveCount(0);
      await dialog.getByRole("button", { name: "Download", exact: true }).click();
      await expect.poll(async () => {
        return mainWindow.evaluate(() => {
          // @ts-expect-error test probe
          return ((window.__speechDownloadIds ?? []) as string[]).includes("text-embedding-model-init");
        });
      }).toBe(true);
      const ids = await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        return (window.__speechDownloadIds ?? []) as string[];
      });
      expect(ids).toContain("text-embedding-model-init");
      expect(ids).not.toContain("speech-model-init");
    } finally {
      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__speechDownloadUnsub?.();
      });
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});

test.describe("Video speech Play downloads models", () => {
  test.use({ e2eTextEmbedCached: false });

  test("Play confirms both downloads, More info opens the speech slide, then transcription starts", async ({
    electronApp,
    mainWindow,
  }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-play-download-"));
    const videoPath = path.join(folder, "clip.mp4");
    fs.writeFileSync(videoPath, "video");
    await mainWindow.evaluate(() => {
      // @ts-expect-error test probe
      window.__speechDownloadIds = [];
      // @ts-expect-error test probe
      window.__speechDownloadUnsub = window.desktopApi.pipelines.onJobProgress((event) => {
        if (event.progress.phase !== "downloading" && event.progress.phase !== "ready") return;
        // @ts-expect-error test probe
        window.__speechDownloadIds.push(`${event.pipelineId}:${event.progress.phase}`);
      });
    });
    try {
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await expect(mainWindow.getByRole("heading", { name: "Video speech to text" })).toHaveCount(0);
      await playSpeechFromFolderMenu(mainWindow, folder);
      const dialog = mainWindow.getByRole("dialog", { name: "Download models for video speech?" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(/Speech to text/)).toBeVisible();
      await expect(dialog.getByText(/Search embedding/)).toBeVisible();
      await expect(dialog.getByText(/About 600 MB/).first()).toBeVisible();
      await dialog.getByRole("button", { name: "More info", exact: true }).click();
      const info = mainWindow.getByRole("dialog", { name: "Video speech to text" });
      await expect(info.getByRole("heading", { name: "Spoken words become text" })).toBeVisible();
      await expect(info.getByText(/Searching photos by how they look stays in English/)).toBeVisible();
      await info.getByRole("button", { name: "Previous", exact: true }).click();
      await dialog.getByRole("button", { name: "Download", exact: true }).click();

      await expect.poll(async () => {
        return mainWindow.evaluate(async (sourcePath) => {
          const rows = await window.desktopApi.getMediaItemsByPaths([sourcePath]);
          const metadata = rows[sourcePath]?.aiMetadata as { speech_analysis?: { text?: string } } | null;
          return metadata?.speech_analysis?.text ?? "";
        }, videoPath);
      }).toBe("hello um there");

      const phases = await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        return (window.__speechDownloadIds ?? []) as string[];
      });
      expect(phases).toContain("speech-model-init:downloading");
      expect(phases).toContain("speech-model-init:ready");
      expect(phases).toContain("text-embedding-model-init:downloading");
      expect(phases).toContain("text-embedding-model-init:ready");
    } finally {
      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__speechDownloadUnsub?.();
      });
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  test("Play can skip the search embedding download", async ({ electronApp, mainWindow }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-play-skip-"));
    fs.writeFileSync(path.join(folder, "clip.mp4"), "video");
    await mainWindow.evaluate(() => {
      // @ts-expect-error test probe
      window.__speechDownloadIds = [];
      // @ts-expect-error test probe
      window.__speechDownloadUnsub = window.desktopApi.pipelines.onJobProgress((event) => {
        // @ts-expect-error test probe
        window.__speechDownloadIds.push(event.pipelineId);
      });
    });
    try {
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await playSpeechFromFolderMenu(mainWindow, folder);
      const dialog = mainWindow.getByRole("dialog", { name: "Download models for video speech?" });
      await dialog.getByRole("checkbox", { name: "Skip search embedding" }).check();
      await dialog.getByRole("button", { name: "Download", exact: true }).click();
      await expect.poll(async () => {
        return mainWindow.evaluate(() => {
          // @ts-expect-error test probe
          return ((window.__speechDownloadIds ?? []) as string[]).includes("video-speech-to-text");
        });
      }).toBe(true);
      const ids = await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        return (window.__speechDownloadIds ?? []) as string[];
      });
      expect(ids).toContain("speech-model-init");
      expect(ids).not.toContain("text-embedding-model-init");
    } finally {
      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__speechDownloadUnsub?.();
      });
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});

test.describe("Video speech to text pipeline", () => {
  test("play asks for a missing speech model, then transcribes only videos", async ({
    electronApp,
    mainWindow,
  }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-e2e-"));
    const videoPath = path.join(folder, "clip.mp4");
    const imagePath = path.join(folder, "photo.jpg");
    fs.writeFileSync(videoPath, "video");
    fs.writeFileSync(imagePath, "image");
    try {
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await expect(mainWindow.getByRole("heading", { name: "Video speech to text" })).toHaveCount(0);
      await playSpeechFromFolderMenu(mainWindow, folder);
      await expect(mainWindow.getByRole("dialog", { name: "Download models for video speech?" })).toBeVisible();
      await expect(mainWindow.getByText(/About 600 MB/)).toBeVisible();
      await mainWindow.getByRole("button", { name: "Cancel", exact: true }).click();

      await enableSpeechModel(mainWindow);
      await mainWindow.getByRole("navigation").getByText("Folders", { exact: true }).click();
      await openFolderSummary(mainWindow, folder);
      const play = mainWindow.getByRole("button", { name: "Run Video speech to text" });
      await expect(play).toBeEnabled({ timeout: 15_000 });
      await collapseBackgroundOperations(mainWindow);
      await play.click();

      await expect.poll(async () => {
        return mainWindow.evaluate(async (sourcePath) => {
          const rows = await window.desktopApi.getMediaItemsByPaths([sourcePath]);
          const metadata = rows[sourcePath]?.aiMetadata as { speech_analysis?: SpeechProbe } | null;
          return metadata?.speech_analysis?.text ?? "";
        }, videoPath);
      }).toBe("hello um there");

      const speech = await mainWindow.evaluate(async (sourcePath) => {
        const rows = await window.desktopApi.getMediaItemsByPaths([sourcePath]);
        return rows[sourcePath]?.aiMetadata as { speech_analysis?: SpeechProbe } | null;
      }, videoPath);
      expect(speech?.speech_analysis?.segments?.[0]?.words).toBeUndefined();
      expect(speech?.speech_analysis?.silence_spans?.length).toBeGreaterThan(0);

      const image = await mainWindow.evaluate(async (sourcePath) => {
        const rows = await window.desktopApi.getMediaItemsByPaths([sourcePath]);
        return rows[sourcePath]?.aiMetadata ?? null;
      }, imagePath);
      expect(JSON.stringify(image ?? {})).not.toContain("speech_analysis");

      await mainWindow.getByRole("button", { name: "Back to images" }).click();
      await mainWindow.getByText("clip.mp4", { exact: true }).click();
      await expect(mainWindow.locator(".media-swiper-theme")).toBeVisible({ timeout: 20_000 });
      await mainWindow.getByRole("button", { name: "Show info" }).click();
      await expect(mainWindow.getByRole("heading", { name: "Speech" })).toBeVisible();
      await expect(mainWindow.getByText("hello um there")).toBeVisible();
      await mainWindow.getByRole("button", { name: "Metadata" }).click();
      await mainWindow.getByRole("button", { name: "Expand speech_analysis" }).click();
      await expect(mainWindow.getByText("hello um there").last()).toBeVisible();
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  test("word timestamps and filler detection follow settings, and a high silence gap stores no spans", async ({
    electronApp,
    mainWindow,
  }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-options-"));
    const videoPath = path.join(folder, "options.mp4");
    fs.writeFileSync(videoPath, "video");
    try {
      await enableSpeechModel(mainWindow);
      await mainWindow.getByRole("checkbox", { name: "Store word timestamps" }).check();
      await mainWindow.getByRole("checkbox", { name: "Detect filler words" }).check();
      const silenceField = mainWindow
        .getByRole("heading", { name: "Minimum silence (ms)", exact: true })
        .locator("xpath=ancestor::div[contains(@class,'justify-between')]")
        .getByRole("spinbutton");
      await silenceField.fill("5000");
      await silenceField.press("Enter");
      await mainWindow.getByRole("navigation").getByText("Folders", { exact: true }).click();
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await collapseBackgroundOperations(mainWindow);
      await mainWindow.getByRole("button", { name: "Run Video speech to text" }).click();
      await expect.poll(async () => {
        return mainWindow.evaluate(async (sourcePath) => {
          const rows = await window.desktopApi.getMediaItemsByPaths([sourcePath]);
          const speech = (rows[sourcePath]?.aiMetadata as { speech_analysis?: SpeechProbe } | null)?.speech_analysis;
          const um = speech?.segments?.[0]?.words?.find((word) => word.text === "um");
          return { filler: um?.filler ?? null, silence: speech?.silence_spans?.length ?? -1 };
        }, videoPath);
      }).toEqual({ filler: true, silence: 0 });
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  test("a failed video is counted as failed and a second missing run skips successes", async ({
    electronApp,
    mainWindow,
  }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-fail-"));
    fs.writeFileSync(path.join(folder, "keep.mp4"), "video");
    fs.writeFileSync(path.join(folder, "fail-speech.mp4"), "video");
    try {
      await enableSpeechModel(mainWindow);
      await mainWindow.getByRole("navigation").getByText("Folders", { exact: true }).click();
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await collapseBackgroundOperations(mainWindow);
      await mainWindow.getByRole("button", { name: "Run Video speech to text" }).click();
      await expect.poll(async () => {
        return mainWindow.evaluate(async (folderPath) => {
          const coverage = await window.desktopApi.getFolderAiCoverage(folderPath, false);
          return { done: coverage.speech.doneCount, failed: coverage.speech.failedCount };
        }, folder);
      }).toEqual({ done: 1, failed: 1 });

      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__speechSkipped = [];
        // @ts-expect-error test probe
        window.__speechSkipUnsub = window.desktopApi.pipelines.onJobProgress((event) => {
          if (event.pipelineId !== "video-speech-to-text") return;
          const details = event.progress.details as { skipped?: number } | null;
          if (typeof details?.skipped === "number") {
            // @ts-expect-error test probe
            window.__speechSkipped.push(details.skipped);
          }
        });
      });
      const folderButton = mainWindow.getByRole("complementary").getByRole("button", { name: path.normalize(folder), exact: true });
      await folderButton.click({ button: "right" });
      const folderMenu = mainWindow.locator("[data-sidebar-tree-menu]");
      await folderMenu.getByRole("menuitem", { name: "AI analysis", exact: true }).click();
      await folderMenu.getByRole("menuitem", { name: "Video speech to text", exact: true }).click();
      await folderMenu.getByRole("menuitem", { name: "Start", exact: true }).click();
      await expect.poll(async () => {
        return mainWindow.evaluate(() => {
          // @ts-expect-error test probe
          const values = (window.__speechSkipped ?? []) as number[];
          return values.includes(1);
        });
      }).toBe(true);
    } finally {
      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__speechSkipUnsub?.();
      });
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  test("a video without voice counts as transcribed, not failed", async ({ electronApp, mainWindow }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-novoice-"));
    const videoPath = path.join(folder, "no-voice.mp4");
    fs.writeFileSync(videoPath, "video");
    try {
      await enableSpeechModel(mainWindow);
      await mainWindow.getByRole("navigation").getByText("Folders", { exact: true }).click();
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await collapseBackgroundOperations(mainWindow);
      await mainWindow.getByRole("button", { name: "Run Video speech to text" }).click();
      await expect.poll(async () => {
        return mainWindow.evaluate(async (folderPath) => {
          const coverage = await window.desktopApi.getFolderAiCoverage(folderPath, false);
          return { done: coverage.speech.doneCount, failed: coverage.speech.failedCount };
        }, folder);
      }).toEqual({ done: 1, failed: 0 });
      const speech = await mainWindow.evaluate(async (sourcePath) => {
        const rows = await window.desktopApi.getMediaItemsByPaths([sourcePath]);
        return (rows[sourcePath]?.aiMetadata as { speech_analysis?: { has_speech?: boolean; text?: string } } | null)
          ?.speech_analysis;
      }, videoPath);
      expect(speech).toMatchObject({ has_speech: false, text: "" });
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  test("a folder where every video failed shows a red card, not green", async ({ electronApp, mainWindow }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-allfail-"));
    fs.writeFileSync(path.join(folder, "fail-speech-1.mp4"), "video");
    fs.writeFileSync(path.join(folder, "fail-speech-2.mp4"), "video");
    try {
      await enableSpeechModel(mainWindow);
      await mainWindow.getByRole("navigation").getByText("Folders", { exact: true }).click();
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await collapseBackgroundOperations(mainWindow);
      await mainWindow.getByRole("button", { name: "Run Video speech to text" }).click();
      await expect.poll(async () => {
        return mainWindow.evaluate(async (folderPath) => {
          const coverage = await window.desktopApi.getFolderAiCoverage(folderPath, false);
          return { done: coverage.speech.doneCount, failed: coverage.speech.failedCount, label: coverage.speech.label };
        }, folder);
      }).toEqual({ done: 0, failed: 2, label: "not_done" });

      await mainWindow.getByRole("button", { name: "Back to images" }).click();
      await openFolderSummary(mainWindow, folder);
      const speechCard = mainWindow
        .getByRole("heading", { name: "Video speech to text" })
        .locator("xpath=ancestor::section[contains(@class,'border')]");
      await expect(speechCard).toHaveClass(/border-destructive/);
      await expect(speechCard).not.toHaveClass(/border-success/);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});

test.describe("Video speech to text progress and cancel", () => {
  test.use({ e2eSpeechStubDelayMs: 8_000 });

  test("shows the current file and model loading hint, and cancel stops the running file", async ({
    electronApp,
    mainWindow,
  }) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "emk-speech-cancel-"));
    fs.writeFileSync(path.join(folder, "first-talk.mp4"), "video");
    fs.writeFileSync(path.join(folder, "second-talk.mp4"), "video");
    try {
      await enableSpeechModel(mainWindow);
      await mainWindow.getByRole("navigation").getByText("Folders", { exact: true }).click();
      await mockFolderDialog(electronApp, folder);
      await mainWindow.getByRole("button", { name: "Add library folder" }).click();
      await clickSidebarLibraryRoot(mainWindow, folder);
      await openFolderSummary(mainWindow, folder);
      await collapseBackgroundOperations(mainWindow);
      await mainWindow.getByRole("button", { name: "Run Video speech to text" }).click();

      const expand = mainWindow.getByRole("button", { name: "Expand background operations panel" });
      if (await expand.isVisible().catch(() => false)) {
        await expand.click();
      }
      const queue = mainWindow.getByLabel("Pipeline queue");
      await expect(queue.getByText(/Loading speech model large-v3-turbo-q5_0/)).toBeVisible({ timeout: 20_000 });
      const currentFile = await mainWindow.evaluate(async () => {
        const snapshot = await window.desktopApi.pipelines.getSnapshot();
        const job = snapshot.running
          .flatMap((bundle) => bundle.jobs)
          .find((item) => item.pipelineId === "video-speech-to-text");
        const details = job?.progress.details as { currentFile?: string } | undefined;
        return details?.currentFile ?? "";
      });
      expect(currentFile).toMatch(/(first|second)-talk\.mp4/);

      const cancelledAt = Date.now();
      await queue.getByRole("button", { name: /^Cancel .*speech/i }).click();
      await expect.poll(async () => {
        return mainWindow.evaluate(async () => {
          const snapshot = await window.desktopApi.pipelines.getSnapshot();
          return snapshot.running.some((bundle) => bundle.jobs.some((job) => job.pipelineId === "video-speech-to-text"));
        });
      }, { timeout: 6_000 }).toBe(false);
      expect(Date.now() - cancelledAt).toBeLessThan(5_000);

      const coverage = await mainWindow.evaluate(async (folderPath) => {
        return window.desktopApi.getFolderAiCoverage(folderPath, false);
      }, folder);
      expect({ done: coverage.speech.doneCount, failed: coverage.speech.failedCount }).toEqual({ done: 0, failed: 0 });
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});
