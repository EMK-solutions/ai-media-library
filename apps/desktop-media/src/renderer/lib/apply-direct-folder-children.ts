import type { FolderAnalysisStatus, FolderNode } from "../../shared/ipc";
import { isPathWithinParent } from "./is-path-within-parent";

export interface DirectFolderChildrenState<TMedia> {
  childrenByPath: Record<string, FolderNode[]>;
  expandedFolders: Set<string>;
  folderAnalysisByPath: Record<string, FolderAnalysisStatus>;
  selectedFolder: string | null;
  mediaItems: TMedia[];
  mediaMetadataByItemId: Record<string, unknown>;
  isFolderLoading: boolean;
}

/**
 * Replace one folder's direct children with the names currently on disk.
 * Drops cached descendants of a child that is no longer there.
 */
export function applyDirectFolderChildren<TMedia>(
  state: DirectFolderChildrenState<TMedia>,
  folderPath: string,
  latestChildren: readonly FolderNode[],
  options?: { expand?: boolean },
): void {
  const latestChildPaths = new Set(latestChildren.map((child) => child.path));
  const previousChildren = state.childrenByPath[folderPath] ?? [];
  const removedChildRoots = previousChildren
    .filter((child) => !latestChildPaths.has(child.path))
    .map((child) => child.path);

  state.childrenByPath[folderPath] = [...latestChildren];

  if (removedChildRoots.length > 0) {
    const belongsToRemovedSubtree = (targetPath: string): boolean =>
      removedChildRoots.some((removedPath) => isPathWithinParent(targetPath, removedPath));

    state.expandedFolders = new Set(
      Array.from(state.expandedFolders).filter((expandedPath) => !belongsToRemovedSubtree(expandedPath)),
    );

    for (const childFolderPath of Object.keys(state.childrenByPath)) {
      if (belongsToRemovedSubtree(childFolderPath)) {
        delete state.childrenByPath[childFolderPath];
      }
    }
    for (const analysisPath of Object.keys(state.folderAnalysisByPath)) {
      if (belongsToRemovedSubtree(analysisPath)) {
        delete state.folderAnalysisByPath[analysisPath];
      }
    }

    if (state.selectedFolder && belongsToRemovedSubtree(state.selectedFolder)) {
      state.selectedFolder = null;
      state.mediaItems = [];
      state.mediaMetadataByItemId = {};
      state.isFolderLoading = false;
    }
  }

  if (options?.expand) {
    state.expandedFolders.add(folderPath);
  }
}
