import { clearDescriptionVectorCache, clearVectorCache } from "../db/semantic-search";
import { clearSpeechVectorCache } from "../db/speech-chunk-search";
import { analyzedPhotosByFolder, detectedFacesByFolder } from "../ipc/state";
import type { FolderScope } from "../lib/folder-scope";

/** The search vectors are loaded again when needed. The lists of finished files lose only folders in scope. */
export function clearFolderMemory(scope: FolderScope): void {
  clearVectorCache();
  clearDescriptionVectorCache();
  clearSpeechVectorCache();
  for (const filesByFolder of [analyzedPhotosByFolder, detectedFacesByFolder]) {
    for (const folder of [...filesByFolder.keys()]) {
      if (scope.contains(folder)) filesByFolder.delete(folder);
    }
  }
}
