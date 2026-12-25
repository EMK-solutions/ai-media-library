import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test as base, type ElectronApplication, type Page, _electron as electron } from "@playwright/test";
import { startModelDownloadServer } from "./model-download-server";
import { startMockOllamaServer, type MockOllamaConfig } from "./mock-ollama";

export const MAIN_JS = path.resolve(__dirname, "../../../dist-electron/main.js");
const ELECTRON_EXECUTABLE_MARKER = path.resolve(__dirname, "../.electron-executable-path");
const DEFAULT_ELECTRON_CACHE_ROOT = path.resolve(__dirname, "../../.cache/electron-dist");

function findElectronInCache(): string | null {
  const executableName = process.platform === "win32" ? "electron.exe" : "electron";
  if (!fs.existsSync(DEFAULT_ELECTRON_CACHE_ROOT)) {
    return null;
  }

  function walk(dir: string): string | null {
    const direct = path.join(dir, executableName);
    if (fs.existsSync(direct)) {
      return direct;
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }
      const nested = walk(path.join(dir, entry.name));
      if (nested) {
        return nested;
      }
    }
    return null;
  }

  return walk(DEFAULT_ELECTRON_CACHE_ROOT);
}

export function resolveElectronExecutablePath(): string {
  const envPath = process.env.EMK_E2E_ELECTRON_EXECUTABLE?.trim();
  if (envPath && fs.existsSync(envPath)) {
    return envPath;
  }

  if (fs.existsSync(ELECTRON_EXECUTABLE_MARKER)) {
    const cachedPath = fs.readFileSync(ELECTRON_EXECUTABLE_MARKER, "utf8").trim();
    if (cachedPath.length > 0) {
      if (fs.existsSync(cachedPath)) {
        return cachedPath;
      }
      throw new Error(
        `Electron executable from ${ELECTRON_EXECUTABLE_MARKER} is missing: ${cachedPath}. Run pnpm run ensure:electron.`,
      );
    }
  }

  const cachedExecutable = findElectronInCache();
  if (cachedExecutable) {
    return cachedExecutable;
  }

  throw new Error(
    `Electron is not installed. Run pnpm run ensure:electron before E2E tests (checked marker ${ELECTRON_EXECUTABLE_MARKER} and ${DEFAULT_ELECTRON_CACHE_ROOT}).`,
  );
}

/** The variables that every launch sets. Both folders keep the user's real data and session out of reach. */
export function createBaseAppEnv(options: {
  userDataPath: string;
  runtimeRootPath: string;
  ollamaBaseUrl: string;
}): Record<string, string> {
  return {
    ...process.env,
    NODE_ENV: "test",
    EMK_DESKTOP_USER_DATA_PATH: options.userDataPath,
    EMK_DESKTOP_RUNTIME_ROOT_PATH: options.runtimeRootPath,
    EMK_OLLAMA_BASE_URL: options.ollamaBaseUrl,
    EMK_E2E_RUN_PIPELINES_UI: "1",
  };
}

interface AppFixtures {
  electronApp: ElectronApplication;
  mainWindow: Page;
}

interface AppOptions {
  ollamaMock: MockOllamaConfig;
  /** Append `Filename: <basename>` to photo analysis prompts (pair with `e2eFilenameBasedAnalysis` mock). */
  e2eFilenameInAnalysisPrompt?: boolean;
  /**
   * When true, `initGeocoder` skips fetching GeoNames (only when `NODE_ENV=test` in main).
   * Use for Playwright tests of the settings/download UX without multi‑GB downloads.
   */
  e2eGeocoderStub?: boolean;
  /** Pre-seed minimal GeoNames cache files so settings can exercise the local-copy branch. */
  e2eGeocoderCachedData?: boolean;
  /** Skip the real Whisper download and return a fixed transcript. */
  e2eSpeechModelStub?: boolean;
  /** Pre-seed stub speech model files so settings offer Use local copy. */
  e2eSpeechModelCached?: boolean;
  /** Skip the real Qwen download and write stub files from the text-model pipeline. */
  e2eTextEmbedStub?: boolean;
  /** Pre-seed stub Qwen files so the speech Play button does not ask for that download. */
  e2eTextEmbedCached?: boolean;
  /**
   * Serve tiny model files over HTTP and point the real Whisper and Qwen download URLs at them.
   * Leaves the download stub flags off so the pipeline uses the normal HTTP download.
   */
  e2eHttpModelDownload?: boolean;
  /** Per-video delay for the stubbed transcript, so specs can observe running state and cancel. */
  e2eSpeechStubDelayMs?: number;
  /** Force model download failure path for ensureDetectorModel in test mode. */
  e2eFailFaceModelDownload?: boolean;
  /** Detect faces in videos without ffmpeg or ONNX. A path containing `no-face-video` stores no faces. */
  e2eVideoFaceStub?: boolean;
  /**
   * When true (default), sets `EMK_E2E_SKIP_STARTUP_AI_MODELS_DOWNLOAD=1` so main skips
   * bundled startup ONNX/native AI downloads. Set false for specs that need cold ArcFace/core
   * models from startup (e.g. `waitForArcFaceModelReady` before explicit `ensureDetectorModel`).
   */
  e2eSkipStartupAiModelsDownload?: boolean;
  /**
   * Optional persistent runtime root for opt-in tests that intentionally download large runtime
   * data, such as real GeoNames. Default E2E tests keep using a disposable temp runtime.
   */
  e2eRuntimeRootPath?: string;
  /**
   * When true, do not set `EMK_E2E_SKIP_PRODUCT_INTRO` so the first-run welcome wizard can auto-open.
   * Default false keeps intro skipped for faster, deterministic specs.
   */
  e2eAllowAutoProductIntro?: boolean;
}

/** Quits the app and starts it again with the same data folders. The caller closes the new one. */
export async function restartApp(app: ElectronApplication): Promise<ElectronApplication> {
  const env = await app.evaluate(() => ({ ...process.env }) as Record<string, string>);
  await app.close();
  return electron.launch({ executablePath: resolveElectronExecutablePath(), args: [MAIN_JS], env });
}

/**
 * Shared Playwright fixture that launches the built Electron app and
 * provides the `electronApp` handle and its first `mainWindow` page.
 *
 * Prerequisites:
 *   pnpm --filter @emk/desktop-media build
 */
export const test = base.extend<AppFixtures & AppOptions>({
  ollamaMock: [{ failFirstChatRequests: 0 }, { option: true }],
  e2eFilenameInAnalysisPrompt: [false, { option: true }],
  e2eGeocoderStub: [false, { option: true }],
  e2eGeocoderCachedData: [false, { option: true }],
  e2eSpeechModelStub: [false, { option: true }],
  e2eSpeechModelCached: [false, { option: true }],
  e2eTextEmbedStub: [false, { option: true }],
  e2eTextEmbedCached: [false, { option: true }],
  e2eHttpModelDownload: [false, { option: true }],
  e2eSpeechStubDelayMs: [0, { option: true }],
  e2eFailFaceModelDownload: [false, { option: true }],
  e2eVideoFaceStub: [false, { option: true }],
  e2eSkipStartupAiModelsDownload: [true, { option: true }],
  e2eRuntimeRootPath: [undefined, { option: true }],
  e2eAllowAutoProductIntro: [false, { option: true }],

  electronApp: async (
    {
      ollamaMock,
      e2eFilenameInAnalysisPrompt,
      e2eGeocoderStub,
      e2eGeocoderCachedData,
      e2eSpeechModelStub,
      e2eSpeechModelCached,
      e2eTextEmbedStub,
      e2eTextEmbedCached,
      e2eHttpModelDownload,
      e2eSpeechStubDelayMs,
      e2eFailFaceModelDownload,
      e2eVideoFaceStub,
      e2eSkipStartupAiModelsDownload,
      e2eRuntimeRootPath,
      e2eAllowAutoProductIntro,
    },
    use,
  ) => {
    const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-userdata-"));
    const runtimeRootPath =
      e2eRuntimeRootPath ?? fs.mkdtempSync(path.join(os.tmpdir(), "emk-e2e-runtime-"));
    if (e2eRuntimeRootPath) {
      fs.mkdirSync(runtimeRootPath, { recursive: true });
    }
    if (e2eSpeechModelCached) {
      const speechDir = path.join(runtimeRootPath, "ai-models", "speech");
      fs.mkdirSync(speechDir, { recursive: true });
      const binaryName = process.platform === "win32" ? "whisper-cli.exe" : "whisper-cli";
      fs.writeFileSync(path.join(speechDir, binaryName), "stub-whisper");
      fs.writeFileSync(path.join(speechDir, "ggml-large-v3-turbo-q5_0.bin"), "stub-model");
      fs.writeFileSync(path.join(speechDir, "ggml-silero-v6.2.0.bin"), "stub-vad");
    }
    if (e2eTextEmbedCached) {
      const textDir = path.join(
        runtimeRootPath,
        "ai-models",
        "huggingface",
        "models",
        "onnx-community",
        "Qwen3-Embedding-0.6B-ONNX",
        "onnx",
      );
      fs.mkdirSync(textDir, { recursive: true });
      const modelRoot = path.dirname(textDir);
      fs.writeFileSync(path.join(modelRoot, "config.json"), "stub");
      fs.writeFileSync(path.join(modelRoot, "tokenizer_config.json"), "stub");
      fs.writeFileSync(path.join(modelRoot, "tokenizer.json"), "stub");
      fs.writeFileSync(path.join(textDir, "model_quantized.onnx"), "stub");
    }
    if (e2eGeocoderCachedData) {
      const citiesDir = path.join(runtimeRootPath, "geonames", "cities1000");
      const admin1Dir = path.join(runtimeRootPath, "geonames", "admin1_codes");
      const admin2Dir = path.join(runtimeRootPath, "geonames", "admin2_codes");
      fs.mkdirSync(citiesDir, { recursive: true });
      fs.mkdirSync(admin1Dir, { recursive: true });
      fs.mkdirSync(admin2Dir, { recursive: true });
      fs.writeFileSync(path.join(citiesDir, "cities1000_2026-04-24.txt"), "cities");
      fs.writeFileSync(path.join(admin1Dir, "admin1CodesASCII_2026-04-24.txt"), "admin1");
      fs.writeFileSync(path.join(admin2Dir, "admin2CodesASCII_2026-04-24.txt"), "admin2");
    }
    const ollama = await startMockOllamaServer(ollamaMock);
    const modelServer = e2eHttpModelDownload ? await startModelDownloadServer() : null;
    const whisperBinaryPlaceholder = path.join(runtimeRootPath, "whisper-cli-placeholder.bin");
    if (modelServer) {
      fs.writeFileSync(whisperBinaryPlaceholder, "placeholder-whisper");
    }
    const app = await electron.launch({
      executablePath: resolveElectronExecutablePath(),
      args: [MAIN_JS],
      env: {
        ...createBaseAppEnv({ userDataPath, runtimeRootPath, ollamaBaseUrl: ollama.baseUrl }),
        ...(e2eAllowAutoProductIntro ? {} : { EMK_E2E_SKIP_PRODUCT_INTRO: "1" }),
        ...(e2eSkipStartupAiModelsDownload
          ? { EMK_E2E_SKIP_STARTUP_AI_MODELS_DOWNLOAD: "1" }
          : {}),
        ...(e2eFilenameInAnalysisPrompt ? { EMK_E2E_ANALYSIS_APPENDED_BASENAME: "1" } : {}),
        ...(e2eGeocoderStub ? { EMK_E2E_GEOCODER_STUB: "1" } : {}),
        ...(e2eSpeechModelStub ? { EMK_E2E_SPEECH_MODEL_STUB: "1" } : {}),
        ...(e2eTextEmbedStub ? { EMK_E2E_TEXT_EMBED_STUB: "1" } : {}),
        ...(modelServer
          ? {
              EMK_TEXT_MODEL_DOWNLOAD_BASE: `${modelServer.origin}/qwen`,
              EMK_SPEECH_MODEL_URL: `${modelServer.origin}/whisper-model.bin`,
              EMK_SPEECH_VAD_URL: `${modelServer.origin}/whisper-vad.bin`,
              WHISPER_CPP_PATH: whisperBinaryPlaceholder,
            }
          : {}),
        ...(e2eSpeechStubDelayMs > 0 ? { EMK_E2E_SPEECH_STUB_DELAY_MS: String(e2eSpeechStubDelayMs) } : {}),
        ...(e2eFailFaceModelDownload ? { EMK_E2E_FAIL_FACE_MODEL_DOWNLOAD: "1" } : {}),
        ...(e2eVideoFaceStub ? { EMK_E2E_VIDEO_FACE_STUB: "1" } : {}),
      },
    });

    try {
      await use(app);
    } finally {
      await app.close();
      await ollama.close();
      if (modelServer) await modelServer.close();
      fs.rmSync(userDataPath, { recursive: true, force: true });
      if (!e2eRuntimeRootPath) {
        fs.rmSync(runtimeRootPath, { recursive: true, force: true });
      }
    }
  },

  mainWindow: async ({ electronApp }, use) => {
    const window = await electronApp.firstWindow({ timeout: 180_000 });
    await window.waitForLoadState("domcontentloaded");
    await use(window);
  },
});

export { expect } from "@playwright/test";
