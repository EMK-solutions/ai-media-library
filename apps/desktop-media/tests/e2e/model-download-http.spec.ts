import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/app-fixture";

const textRuntimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "emk-http-text-"));
const speechRuntimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "emk-http-speech-"));

async function openSpeechSettings(mainWindow: Page): Promise<void> {
  await mainWindow.getByRole("navigation").getByText("Settings", { exact: true }).click();
  await mainWindow.getByText("Video speech to text", { exact: true }).click();
}

test.describe("Real text embedding download", () => {
  test.use({
    e2eRuntimeRootPath: textRuntimeRoot,
    e2eHttpModelDownload: true,
    e2eSpeechModelStub: false,
    e2eTextEmbedStub: false,
    e2eTextEmbedCached: false,
  });

  test("settings Download fetches Qwen bytes over HTTP", async ({ mainWindow }) => {
    const messages: string[] = [];
    await mainWindow.evaluate(() => {
      // @ts-expect-error test probe
      window.__textDownloadUnsub = window.desktopApi.pipelines.onJobProgress((event) => {
        if (event.pipelineId !== "text-embedding-model-init") return;
        // @ts-expect-error test probe
        (window.__textDownloadMessages ??= []).push(event.progress.message ?? "");
      });
    });
    try {
      await openSpeechSettings(mainWindow);
      const text = mainWindow.getByRole("group", { name: "Qwen3-Embedding-0.6B" });
      await expect(text).toContainText("is not downloaded yet");
      await text.getByRole("button", { name: "Download", exact: true }).click();
      await expect(text).toContainText("Qwen3-Embedding-0.6B is on this computer.", { timeout: 20_000 });
      const configPath = path.join(
        textRuntimeRoot,
        "ai-models",
        "huggingface",
        "models",
        "onnx-community",
        "Qwen3-Embedding-0.6B-ONNX",
        "config.json",
      );
      expect(fs.readFileSync(configPath, "utf8")).toContain("emk-http-model");
      const seen = await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        return (window.__textDownloadMessages ?? []) as string[];
      });
      messages.push(...seen);
      expect(messages.some((message) => message.includes("MB"))).toBe(true);
    } finally {
      await mainWindow.evaluate(() => {
        // @ts-expect-error test probe
        window.__textDownloadUnsub?.();
      });
    }
  });
});

test.describe("Real speech model download", () => {
  test.use({
    e2eRuntimeRootPath: speechRuntimeRoot,
    e2eHttpModelDownload: true,
    e2eSpeechModelStub: false,
    e2eTextEmbedStub: false,
    e2eTextEmbedCached: false,
  });

  test("settings Download fetches Whisper weights over HTTP", async ({ mainWindow }) => {
    await openSpeechSettings(mainWindow);
    const speech = mainWindow.getByRole("group", { name: "Whisper large-v3-turbo" });
    await expect(speech).toContainText("is not downloaded yet");
    await speech.getByRole("button", { name: "Download", exact: true }).click();
    await expect(speech).toContainText("Whisper large-v3-turbo is on this computer.", { timeout: 20_000 });
    const modelPath = path.join(speechRuntimeRoot, "ai-models", "speech", "ggml-large-v3-turbo-q5_0.bin");
    const vadPath = path.join(speechRuntimeRoot, "ai-models", "speech", "ggml-silero-v6.2.0.bin");
    expect(fs.readFileSync(modelPath, "utf8")).toContain("emk-http-model");
    expect(fs.readFileSync(vadPath, "utf8")).toContain("emk-http-model");
  });
});
