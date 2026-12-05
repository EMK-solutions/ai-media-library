import { app, ipcMain } from "electron";
import { IPC_CHANNELS } from "../../src/shared/ipc";
import { resolveHuggingfaceModelsRoot, resolveModelsPath } from "../app-paths";
import { deleteSpeechModelLocalCopy, deleteTextEmbeddingModelDir } from "../speech/delete-local-model";
import { speechModelFilesIn, speechModelFilesReady } from "../speech/speech-model-paths";
import { textEmbeddingModelReady } from "../text-embedding/ensure-text-embedding-model";
import { resetTextEmbedder } from "../text-embedding/qwen3-text-embedder";
import { textEmbeddingModelDir } from "../text-embedding/text-model-paths";

export function registerSpeechHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.getSpeechModelCacheStatus, async () => {
    const files = speechModelFilesIn(resolveModelsPath(app));
    return { hasLocalCopy: speechModelFilesReady(files) };
  });
  ipcMain.handle(IPC_CHANNELS.deleteSpeechModelLocalCopy, async () => {
    const files = speechModelFilesIn(resolveModelsPath(app));
    await deleteSpeechModelLocalCopy(files);
    return { hasLocalCopy: speechModelFilesReady(files) };
  });
  ipcMain.handle(IPC_CHANNELS.getTextEmbeddingModelCacheStatus, async () => {
    const rootDir = textEmbeddingModelDir(resolveHuggingfaceModelsRoot(app));
    return { hasLocalCopy: textEmbeddingModelReady(rootDir) };
  });
  ipcMain.handle(IPC_CHANNELS.deleteTextEmbeddingModelLocalCopy, async () => {
    const rootDir = textEmbeddingModelDir(resolveHuggingfaceModelsRoot(app));
    resetTextEmbedder();
    await deleteTextEmbeddingModelDir(rootDir);
    return { hasLocalCopy: textEmbeddingModelReady(rootDir) };
  });
}
