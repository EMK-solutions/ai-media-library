import { describe, expect, it } from "vitest";
import type { FolderAnalysisStatus, FolderNode } from "../../shared/ipc";
import { applyDirectFolderChildren, type DirectFolderChildrenState } from "./apply-direct-folder-children";

function node(path: string, name: string): FolderNode {
  return { path, name, hasSubdirectories: false };
}

function status(): FolderAnalysisStatus {
  return {
    state: "not_scanned",
    photoAnalyzedAt: null,
    faceAnalyzedAt: null,
    semanticIndexedAt: null,
    metadataScannedAt: null,
    lastUpdatedAt: null,
  };
}

function tree(): DirectFolderChildrenState<{ id: string }> {
  return {
    childrenByPath: {
      "C:/Lib": [node("C:/Lib/Old", "Old")],
      "C:/Lib/Old": [node("C:/Lib/Old/day1", "day1")],
    },
    expandedFolders: new Set(["C:/Lib", "C:/Lib/Old"]),
    folderAnalysisByPath: {
      "C:/Lib/Old": status(),
      "C:/Lib/Old/day1": status(),
    },
    selectedFolder: "C:/Lib",
    mediaItems: [{ id: "photo" }],
    mediaMetadataByItemId: { photo: { title: "photo" } },
    isFolderLoading: true,
  };
}

describe("applyDirectFolderChildren", () => {
  it("shows the renamed child and drops the old name and its cached descendants", () => {
    const state = tree();
    applyDirectFolderChildren(state, "C:/Lib", [node("C:/Lib/New", "New")]);

    expect(state.childrenByPath["C:/Lib"]?.map((child) => child.name)).toEqual(["New"]);
    expect(state.childrenByPath["C:/Lib/Old"]).toBeUndefined();
    expect(state.expandedFolders.has("C:/Lib/Old")).toBe(false);
    expect(state.folderAnalysisByPath["C:/Lib/Old"]).toBeUndefined();
    expect(state.selectedFolder).toBe("C:/Lib");
    expect(state.mediaItems).toHaveLength(1);
  });

  it("clears a selection that was inside a child folder that no longer exists", () => {
    const state = tree();
    state.selectedFolder = "C:/Lib/Old/day1";
    applyDirectFolderChildren(state, "C:/Lib", [node("C:/Lib/New", "New")]);

    expect(state.selectedFolder).toBeNull();
    expect(state.mediaItems).toEqual([]);
    expect(state.isFolderLoading).toBe(false);
  });
});
