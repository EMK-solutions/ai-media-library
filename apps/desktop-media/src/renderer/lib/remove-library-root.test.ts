import { describe, expect, it } from "vitest";
import type { FolderAnalysisStatus } from "../../shared/ipc";
import { createDesktopStore, type DesktopStore } from "../stores/desktop-store";
import { clearForgottenFolderState, removeLibraryRootFromStore } from "./remove-library-root";

const PHOTOS = "C:\\photos";
const INSIDE = "C:\\photos\\2024";
const SIMILAR = "C:\\photos 2";
const PATHS = [PHOTOS, INSIDE, SIMILAR];

const forEachPath = <T>(value: T): Record<string, T> => Object.fromEntries(PATHS.map((path) => [path, value]));

function storeWith(selectedFolder: string | null, libraryRoots = [PHOTOS, SIMILAR]): DesktopStore {
  return createDesktopStore({
    libraryRoots,
    selectedFolder,
    isFolderLoading: true,
    mediaItems: [{ id: "a.jpg", title: "a.jpg" }] as never,
    expandedFolders: new Set(PATHS),
    childrenByPath: forEachPath([]),
    folderAnalysisByPath: forEachPath({} as FolderAnalysisStatus),
    folderStatusProgressByPath: forEachPath({}),
    semanticResults: [{}] as never,
    semanticStatus: "1 result",
    semanticSearching: true,
  });
}

describe("removeLibraryRootFromStore", () => {
  it.each([PHOTOS, INSIDE])("closes the selected folder %s", (selected) => {
    const store = storeWith(selected);
    removeLibraryRootFromStore(store, PHOTOS);
    expect(store.getState()).toMatchObject({
      libraryRoots: [SIMILAR],
      selectedFolder: null,
      mediaItems: [],
      isFolderLoading: false,
    });
  });

  it("keeps a selected folder outside", () => {
    const store = storeWith(SIMILAR);
    removeLibraryRootFromStore(store, PHOTOS);
    expect(store.getState()).toMatchObject({ selectedFolder: SIMILAR, isFolderLoading: true });
    expect(store.getState().mediaItems).toHaveLength(1);
  });

  it("forgets the tree of the folder and keeps the one of a similar name", () => {
    const store = storeWith(null);
    removeLibraryRootFromStore(store, PHOTOS);
    const { expandedFolders, childrenByPath, folderAnalysisByPath } = store.getState();
    expect([...expandedFolders]).toEqual([SIMILAR]);
    expect(Object.keys(childrenByPath)).toEqual([SIMILAR]);
    expect(Object.keys(folderAnalysisByPath)).toEqual([SIMILAR]);
  });
});

describe("clearForgottenFolderState", () => {
  it("clears the status of the folder only, and the AI search results", () => {
    const store = storeWith(null);
    clearForgottenFolderState(store, PHOTOS);
    expect(Object.keys(store.getState().folderStatusProgressByPath)).toEqual([SIMILAR]);
    expect(store.getState()).toMatchObject({ semanticResults: [], semanticStatus: null, semanticSearching: false });
  });

  it("keeps the status of another library folder inside it", () => {
    const store = storeWith(null, [PHOTOS, INSIDE]);
    clearForgottenFolderState(store, PHOTOS);
    expect(Object.keys(store.getState().folderStatusProgressByPath)).toEqual([INSIDE, SIMILAR]);
  });
});
