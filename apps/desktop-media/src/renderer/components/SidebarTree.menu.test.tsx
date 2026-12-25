// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FolderAiSidebarRollup } from "../../shared/ipc";
import { DesktopStoreProvider } from "../stores/desktop-store";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import { SidebarTree } from "./SidebarTree";

const FOLDER = "Library";

function renderTree(rollup?: FolderAiSidebarRollup, onSelectFolder = vi.fn()): void {
  render(
    <DesktopStoreProvider>
      <div>
        <SidebarTree
          roots={[FOLDER]}
          selectedFolder={null}
          expanded={new Set()}
          childrenByPath={{}}
          folderAnalysisByPath={{}}
          folderRollupByPath={rollup ? { [FOLDER]: rollup } : {}}
          collapsed={false}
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

describe("SidebarTree folder status icon", () => {
  afterEach(cleanup);

  it.each<[FolderAiSidebarRollup, string, string]>([
    ["all_done", "lucide-square-check", "text-success"],
    ["partial", "lucide-square", "text-primary"],
    ["not_done", "lucide-square", "text-muted-foreground"],
    ["empty", "lucide-square", "text-muted-foreground"],
    ["photo_analysis_waiting", "lucide-square", "text-warning"],
    ["failed", "lucide-square-x", "text-destructive"],
  ])("shows %s with %s in %s", (rollup, icon, color) => {
    renderTree(rollup);
    const svg = screen.getByRole("button", { name: FOLDER }).querySelector("svg");
    expect(svg).toHaveClass(icon);
    expect(svg).toHaveClass(color);
  });

  it("names failed files in the tooltip of a folder where everything failed", () => {
    renderTree("failed");
    expect(screen.getByTitle(/^Subtree: all files failed/)).toBeInTheDocument();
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

  it("ignores clicks in a confirm dialog: the menu stays open and no folder is selected", () => {
    const onSelectFolder = vi.fn();
    renderTree(undefined, onSelectFolder);
    openMenu();
    onSelectFolder.mockClear();

    const cancel = screen.getByRole("button", { name: "Cancel" });
    fireEvent.pointerDown(cancel);
    fireEvent.click(cancel);

    expect(screen.getByRole("menu", { name: "Folder menu" })).toBeVisible();
    expect(onSelectFolder).not.toHaveBeenCalled();
  });
});
