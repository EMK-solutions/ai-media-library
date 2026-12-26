// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FolderStatusJobId, FolderStatusProgress } from "../../shared/folder-status";
import { DEFAULT_FOLDER_SCANNING_SETTINGS, type FolderAnalysisStatus } from "../../shared/ipc";
import { setFolderStatusJob } from "../actions/folder-dashboard-actions";
import { DesktopStoreProvider, useDesktopStoreApi, type DesktopStore } from "../stores/desktop-store";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import { SidebarTree } from "./SidebarTree";

const FOLDER = "Library";

let store: DesktopStore;

function StoreProbe(): null {
  store = useDesktopStoreApi();
  return null;
}

interface TreeOptions {
  progress?: FolderStatusProgress;
  jobs?: FolderStatusJobId[];
  running?: boolean;
  onSelectFolder?: (folderPath: string) => void;
  roots?: string[];
}

const RUNNING: FolderAnalysisStatus = {
  state: "in_progress",
  photoAnalyzedAt: null,
  faceAnalyzedAt: null,
  semanticIndexedAt: null,
  metadataScannedAt: null,
  lastUpdatedAt: null,
};

function renderTree({ progress, jobs, running = false, onSelectFolder = vi.fn(), roots = [FOLDER] }: TreeOptions = {}): void {
  const folderScanningSettings = jobs
    ? { ...DEFAULT_FOLDER_SCANNING_SETTINGS, folderStatusJobs: jobs }
    : DEFAULT_FOLDER_SCANNING_SETTINGS;
  render(
    <DesktopStoreProvider initialState={{ folderScanningSettings }}>
      <StoreProbe />
      <div>
        <SidebarTree
          roots={roots}
          selectedFolder={null}
          expanded={new Set()}
          childrenByPath={{}}
          folderAnalysisByPath={running ? { [FOLDER]: RUNNING } : {}}
          folderStatusProgressByPath={progress ? { [FOLDER]: progress } : {}}
          onToggleExpand={vi.fn()}
          onSelectFolder={onSelectFolder}
          onRemoveLibrary={vi.fn()}
          onScanForFileChanges={vi.fn()}
          onCancelMetadataScan={vi.fn()}
          onAnalyzePhotos={vi.fn()}
          onCancelAnalysis={vi.fn()}
          onDetectFaces={vi.fn()}
          onCancelFaceDetection={vi.fn()}
          onIndexSemantic={vi.fn()}
          onCancelSemanticIndex={vi.fn()}
          onOpenFolderAiSummary={vi.fn()}
          onCheckDuplicateFiles={vi.fn()}
        />
        <button type="button">Outside the menu</button>
        <ConfirmActionDialog open title="Download data?" confirmLabel="Download" isBusy={false} onConfirm={vi.fn()} onCancel={vi.fn()}>
          About 2 GB.
        </ConfirmActionDialog>
      </div>
    </DesktopStoreProvider>,
  );
}

function openMenu(): void {
  fireEvent.contextMenu(screen.getByRole("button", { name: FOLDER }));
}

describe("SidebarTree folder status", () => {
  afterEach(cleanup);

  const DONE = { done: 148, failed: 0, total: 148 };
  const ANALYSIS_OPEN: FolderStatusProgress = {
    semantic: DONE,
    face: DONE,
    photo: { done: 40, failed: 0, total: 148 },
  };

  const folderButton = (): HTMLElement => screen.getByRole("button", { name: FOLDER });
  const mark = (): Element => folderButton().firstElementChild!;

  it("describes the open jobs and keeps the folder name as the name of the button", () => {
    renderTree({ progress: ANALYSIS_OPEN });
    expect(folderButton()).toHaveAccessibleName(FOLDER);
    expect(folderButton()).toHaveAccessibleDescription("In progress. Image analysis: 40 of 148");
    expect(mark()).toHaveAttribute("title", "In progress\nImage analysis: 40 of 148");
    expect(mark()).toHaveAttribute("data-folder-status", "inProgress");
    expect(screen.getByRole("button", { name: "Expand folder" })).toHaveAttribute("title", "Expand folder");
  });

  it("shows the short name of a library folder and keeps its full path as name and tooltip", () => {
    const root = "C:\\Archive\\Family photos";
    renderTree({ roots: [root], jobs: [], running: false });
    const button = screen.getByRole("button", { name: root });
    expect(button).toHaveTextContent(/^Family photos$/);
    expect(button).toHaveAttribute("title", root);
  });

  it("has only named groups, so that a hovered panel does not show every More button", () => {
    renderTree();
    const row = folderButton().closest(".group\\/tree-row");
    expect(row).not.toBeNull();
    const classes = [row!, ...row!.querySelectorAll("*")].flatMap((element) => [...element.classList]);
    expect(classes.filter((name) => name === "group" || /^group-(?:hover|focus-within):/.test(name))).toEqual([]);
  });

  it("shows no spinner when the counts could not be read", () => {
    renderTree();
    expect(mark()).toHaveAttribute("data-folder-status", "loading");
    act(() => store.setState((state) => void (state.folderStatusUnavailable = true)));
    expect(mark()).toBeEmptyDOMElement();
    expect(mark()).toHaveAttribute("title", "Status not available");
    expect(folderButton()).toHaveAccessibleDescription("Status not available");
  });

  it("follows the selected jobs without new counts", () => {
    renderTree({ progress: ANALYSIS_OPEN });
    act(() => setFolderStatusJob(store, "photo", false));
    expect(mark()).toHaveAttribute("data-folder-status", "done");
    expect(folderButton()).toHaveAccessibleDescription("Done");

    act(() => setFolderStatusJob(store, "geo", true));
    expect(mark()).toHaveAttribute("data-folder-status", "loading");
  });

  it("shows no mark and says nothing without selected jobs", () => {
    renderTree({ progress: ANALYSIS_OPEN, jobs: [] });
    expect(mark().querySelector("svg")).toBeNull();
    expect(mark()).not.toHaveAttribute("title");
    expect(folderButton()).not.toHaveAttribute("aria-describedby");
  });

  it("shows a running job, also without selected jobs", () => {
    renderTree({ jobs: [], running: true });
    expect(mark()).toHaveAttribute("data-folder-status", "running");
    expect(folderButton()).toHaveAccessibleDescription("Running");
  });
});

describe("SidebarTree folder menu dismissal", () => {
  afterEach(() => {
    fireEvent.pointerDown(document.body);
    cleanup();
  });

  it("closes when the pointer goes down outside the menu", () => {
    renderTree();
    openMenu();
    expect(screen.getByRole("menu", { name: "Folder menu" })).toBeVisible();

    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside the menu" }));

    expect(screen.queryByRole("menu", { name: "Folder menu" })).not.toBeInTheDocument();
  });

  it("stays open when the pointer goes down inside the menu, including a nested page", () => {
    renderTree();
    openMenu();
    fireEvent.pointerDown(screen.getByRole("menuitem", { name: "Dashboard" }));
    expect(screen.getByRole("menu", { name: "Folder menu" })).toBeVisible();

    fireEvent.click(screen.getByRole("menuitem", { name: "Scan for changes" }));
    fireEvent.pointerDown(screen.getByRole("menuitem", { name: (name: string) => name === "Start" }));
    expect(screen.getByRole("menu", { name: "Folder menu" })).toBeVisible();
    expect(screen.getByText("Settings")).toBeVisible();
  });

  it("closes when the panel is hidden", () => {
    renderTree();
    openMenu();
    act(() => store.setState((state) => void (state.navigationPanel = { ...state.navigationPanel, visible: false })));
    expect(screen.queryByRole("menu", { name: "Folder menu" })).not.toBeInTheDocument();
  });

  it("ignores clicks in a confirm dialog: the menu stays open and no folder is selected", () => {
    const onSelectFolder = vi.fn();
    renderTree({ onSelectFolder });
    openMenu();
    onSelectFolder.mockClear();

    const cancel = screen.getByRole("button", { name: "Cancel" });
    fireEvent.pointerDown(cancel);
    fireEvent.click(cancel);

    expect(screen.getByRole("menu", { name: "Folder menu" })).toBeVisible();
    expect(onSelectFolder).not.toHaveBeenCalled();
  });
});

describe("SidebarTree folder menu position", () => {
  const EDGE = 8;
  let menuHeight = 0;
  let resizeCallbacks: (() => void)[] = [];

  beforeEach(() => {
    menuHeight = 137;
    resizeCallbacks = [];
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(260);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => menuHeight);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resizeCallbacks.push(callback);
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
  });

  afterEach(() => {
    fireEvent.pointerDown(document.body);
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const openMenuAt = (clientX: number, clientY: number): void => {
    fireEvent.contextMenu(screen.getByRole("button", { name: FOLDER }), { clientX, clientY });
  };
  const menuCorner = (): { left: number; top: number } => {
    const { left, top } = screen.getByRole("menu", { name: "Folder menu" }).style;
    return { left: Number.parseFloat(left), top: Number.parseFloat(top) };
  };

  it("opens at the pointer when there is room", () => {
    renderTree();
    openMenuAt(94, 100);
    expect(menuCorner()).toEqual({ left: 94, top: 100 });
  });

  it("is moved into the window as soon as it opens near the bottom right corner", () => {
    renderTree();
    openMenuAt(window.innerWidth - 10, window.innerHeight - 10);
    expect(menuCorner()).toEqual({
      left: window.innerWidth - 260 - EDGE,
      top: window.innerHeight - 137 - EDGE,
    });
  });

  it("stays in the window when another page makes it higher", () => {
    renderTree();
    openMenuAt(94, window.innerHeight - 10);
    menuHeight = 300;
    act(() => resizeCallbacks.forEach((callback) => callback()));
    expect(menuCorner().top).toBe(window.innerHeight - 300 - EDGE);
  });

  it("starts at the top edge when the window is lower than the menu", () => {
    renderTree();
    menuHeight = window.innerHeight + 100;
    openMenuAt(94, 300);
    expect(menuCorner().top).toBe(EDGE);
  });
});
