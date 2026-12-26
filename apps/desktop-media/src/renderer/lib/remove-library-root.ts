import type { DesktopStore } from "../stores/desktop-store";
import { isPathWithinParent } from "./is-path-within-parent";

/** Takes a folder out of the library and closes what the window shows of it. Records and files stay. */
export function removeLibraryRootFromStore(store: DesktopStore, rootPath: string): void {
  store.setState((s) => {
    s.libraryRoots = s.libraryRoots.filter((root) => root !== rootPath);

    if (s.selectedFolder && isPathWithinParent(s.selectedFolder, rootPath)) {
      s.selectedFolder = null;
      s.mediaItems = [];
      s.mediaMetadataByItemId = {};
      s.isFolderLoading = false;
    }

    s.expandedFolders = new Set(
      Array.from(s.expandedFolders).filter((expandedPath) => !isPathWithinParent(expandedPath, rootPath)),
    );

    for (const folderPath of Object.keys(s.childrenByPath)) {
      if (isPathWithinParent(folderPath, rootPath)) {
        delete s.childrenByPath[folderPath];
      }
    }
    for (const folderPath of Object.keys(s.folderAnalysisByPath)) {
      if (isPathWithinParent(folderPath, rootPath)) {
        delete s.folderAnalysisByPath[folderPath];
      }
    }
  });
}

/** Call it after records were deleted, also when only a part is gone, because the results can show deleted items. */
export function clearSearchResults(store: DesktopStore): void {
  store.setState((s) => {
    s.semanticResults = [];
    s.semanticStatus = null;
    s.semanticSearching = false;
  });
}

/** Call it after all records of the folder were deleted. */
export function clearForgottenFolderState(store: DesktopStore, folderPath: string): void {
  store.setState((s) => {
    // Files in another folder of the library keep their records, so its status stays right.
    const keptRoots = s.libraryRoots.filter((root) => root !== folderPath);
    for (const statusPath of Object.keys(s.folderStatusProgressByPath)) {
      const isKept = keptRoots.some((root) => isPathWithinParent(statusPath, root));
      if (!isKept && isPathWithinParent(statusPath, folderPath)) {
        delete s.folderStatusProgressByPath[statusPath];
      }
    }
  });
  clearSearchResults(store);
}
