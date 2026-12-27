import { BrowserWindow } from "electron";
import { IPC_CHANNELS } from "../../src/shared/ipc";
import { refreshObservedStateForPaths } from "../db/file-identity";
import { getMediaItemMetadataByPaths, readStarRatingOfFile, upsertMediaItemFromFilePath } from "../db/media-item-metadata";
import { isFileStarRatingUnknown, markStarRatingWriteFailed, storeFileStarRating } from "../db/star-rating-review";
import { canonicalPathKeyForEmbeddedWriteQueue } from "../lib/embedded-write-path-key";
import { writeStarRatingToMediaFile } from "../lib/write-star-rating-exiftool";

/** Serialize ExifTool writes per path so overlapping async writes cannot leave an older star rating on disk. */
const embeddedStarWriteTailByPath = new Map<string, Promise<void>>();

function enqueueEmbeddedStarWrite(sourcePath: string, starRating: number): Promise<void> {
  const key = canonicalPathKeyForEmbeddedWriteQueue(sourcePath);
  const prev = embeddedStarWriteTailByPath.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(() => writeStarRatingToMediaFile(sourcePath, starRating));
  embeddedStarWriteTailByPath.set(key, next);
  const forget = (): void => {
    if (embeddedStarWriteTailByPath.get(key) === next) {
      embeddedStarWriteTailByPath.delete(key);
    }
  };
  next.then(forget, forget);
  return next;
}

/**
 * Pushes refreshed catalog rows to the renderer, so that the grid shows the new values without the
 * user having to re-select the folder.
 */
export function notifyRendererMetadataRefresh(sourcePaths: string[], libraryId: string): void {
  const byPath = getMediaItemMetadataByPaths(sourcePaths, libraryId);
  if (Object.keys(byPath).length === 0) return;
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      try {
        win.webContents.send(IPC_CHANNELS.mediaItemMetadataRefreshed, byPath);
      } catch {
        // Window may be disposed; safe to ignore.
      }
    }
  }
}

/** Writes the rating of the app into the file. When that fails, the photo goes on the review list. */
export async function writeStarRatingIntoFile(
  sourcePath: string,
  starRating: number,
  libraryId: string,
): Promise<void> {
  try {
    await enqueueEmbeddedStarWrite(sourcePath, starRating);
  } catch (error) {
    // The review list shows both ratings. For photos from an older version, the one in the file is not known yet.
    if (isFileStarRatingUnknown(sourcePath, libraryId)) {
      const found = await readStarRatingOfFile(sourcePath).catch(() => null);
      if (found !== null) storeFileStarRating(sourcePath, found, libraryId);
    }
    markStarRatingWriteFailed(sourcePath, starRating, libraryId);
    throw error;
  }
  const refreshed = await refreshObservedStateForPaths([sourcePath], libraryId);
  const observedState = refreshed[sourcePath];
  await upsertMediaItemFromFilePath({
    filePath: sourcePath,
    libraryId,
    observedState,
    writtenStarRating: starRating,
    trustedEmbeddedMetadataWrite: observedState?.strongHash == null,
  });
  notifyRendererMetadataRefresh([sourcePath], libraryId);
}
