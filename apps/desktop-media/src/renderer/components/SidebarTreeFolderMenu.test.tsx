// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DesktopStoreProvider } from "../stores/desktop-store";
import { SidebarTreeFolderMenu, type SidebarTreeFolderMenuProps } from "./SidebarTreeFolderMenu";

const FOLDER_PATH = "C:\\photos";

function renderMenu(
  overrides: Partial<SidebarTreeFolderMenuProps> = {},
): SidebarTreeFolderMenuProps {
  const props: SidebarTreeFolderMenuProps = {
    menuRef: { current: null },
    style: { position: "fixed" },
    folderPath: FOLDER_PATH,
    isLibraryRoot: true,
    isMetadataScanRunning: false,
    scanIncludeSubfolders: true,
    onScanIncludeSubfoldersChange: vi.fn(),
    duplicateIncludeSubfolders: true,
    onDuplicateIncludeSubfoldersChange: vi.fn(),
    onClose: vi.fn(),
    onOpenFolderAiSummary: vi.fn(),
    onScanForFileChanges: vi.fn(),
    onCancelMetadataScan: vi.fn(),
    onRemoveLibrary: vi.fn(),
    onAnalyzePhotos: vi.fn(),
    onCancelAnalysis: vi.fn(),
    onDetectFaces: vi.fn(),
    onCancelFaceDetection: vi.fn(),
    onIndexSemantic: vi.fn(),
    onCancelSemanticIndex: vi.fn(),
    onCheckDuplicateFiles: vi.fn(),
    ...overrides,
  };
  render(
    <DesktopStoreProvider>
      <SidebarTreeFolderMenu {...props} />
    </DesktopStoreProvider>,
  );
  return props;
}

function menuItemLabels(): string[] {
  return screen.getAllByRole("menuitem").map((item) => item.textContent?.replace(/\s+/g, " ").trim() ?? "");
}

function headerPrecedesOptions(headerName: string): boolean {
  const header = screen.getByRole("menuitem", { name: headerName });
  const separator = screen.getByRole("separator");
  const following = Node.DOCUMENT_POSITION_FOLLOWING;
  const separatorFollowsHeader = (header.compareDocumentPosition(separator) & following) !== 0;
  const optionFollowsSeparator = screen.getAllByRole("menuitem").some((item) => {
    if (item === header) return false;
    return (separator.compareDocumentPosition(item) & following) !== 0;
  });
  return separatorFollowsHeader && optionFollowsSeparator;
}

describe("SidebarTreeFolderMenu", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the first-level actions in order", () => {
    renderMenu();
    expect(menuItemLabels()).toEqual([
      "Dashboard",
      "Scan for changes",
      "AI analysis",
      "Find duplicates",
      "Remove (does not delete)",
    ]);
  });

  it("hides remove on a nested folder and hides duplicates when that action is absent", () => {
    renderMenu({ isLibraryRoot: false, onCheckDuplicateFiles: undefined });
    expect(screen.queryByRole("menuitem", { name: "Remove (does not delete)" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Find duplicates" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("opens the dashboard and closes the menu", () => {
    const props = renderMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Dashboard" }));
    expect(props.onOpenFolderAiSummary).toHaveBeenCalledWith(FOLDER_PATH);
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it("opens each second page and returns with Back", () => {
    renderMenu();

    fireEvent.click(screen.getByRole("menuitem", { name: "Scan for changes" }));
    expect(headerPrecedesOptions("Scan for changes")).toBe(true);
    expect(screen.getByRole("menuitem", { name: (name: string) => name === "Start" })).toBeVisible();
    expect(screen.getByText("Settings")).toBeVisible();
    expect(screen.getByRole("menuitemcheckbox", { name: "Include sub-folders" })).toBeChecked();
    fireEvent.click(screen.getByRole("menuitem", { name: "Scan for changes" }));
    expect(screen.getByRole("menuitem", { name: "Dashboard" })).toBeVisible();

    fireEvent.click(screen.getByRole("menuitem", { name: "AI analysis" }));
    expect(headerPrecedesOptions("Back")).toBe(true);
    expect(screen.getByRole("menuitem", { name: (name) => name === "Face detection" })).toBeVisible();
    expect(screen.queryByRole("menuitem", { name: (name: string) => name === "Start" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Dashboard" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "Back" }));

    fireEvent.click(screen.getByRole("menuitem", { name: "Find duplicates" }));
    expect(screen.getByRole("menuitem", { name: (name: string) => name === "Start" })).toBeVisible();
    fireEvent.click(screen.getByRole("menuitem", { name: "Find duplicates" }));
    expect(screen.getByRole("menuitem", { name: "Dashboard" })).toBeVisible();
  });

  it("opens an AI job on the third level and runs it with the option values", () => {
    const props = renderMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "AI analysis" }));
    fireEvent.click(screen.getByRole("menuitem", { name: (name) => name === "Face detection" }));
    expect(headerPrecedesOptions("Face detection")).toBe(true);
    expect(screen.getByRole("menuitem", { name: (name: string) => name === "Start" })).toBeVisible();
    expect(screen.getByText("Settings")).toBeVisible();
    expect(screen.getByRole("menuitemcheckbox", { name: "Include sub-folders" })).toBeChecked();
    expect(screen.getByRole("menuitemcheckbox", { name: "Override existing" })).not.toBeChecked();
    expect(screen.getByRole("menuitemcheckbox", { name: "Include videos" })).toBeChecked();
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Override existing" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Face detection" }));
    expect(screen.getByRole("menuitem", { name: (name) => name === "Index images for AI search" })).toBeVisible();
    expect(screen.queryByRole("menuitem", { name: (name: string) => name === "Start" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: (name) => name === "Face detection" }));
    fireEvent.click(screen.getByRole("menuitem", { name: (name: string) => name === "Start" }));
    expect(props.onDetectFaces).toHaveBeenCalledWith(FOLDER_PATH, true, true, { includeVideos: true });
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it("starts a scan with the include-subfolders choice and keeps the menu open on cancel", () => {
    const startProps = renderMenu({ scanIncludeSubfolders: false });
    fireEvent.click(screen.getByRole("menuitem", { name: "Scan for changes" }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Include sub-folders" }));
    expect(startProps.onScanIncludeSubfoldersChange).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole("menuitem", { name: (name: string) => name === "Start" }));
    expect(startProps.onScanForFileChanges).toHaveBeenCalledWith(FOLDER_PATH, false);
    expect(startProps.onClose).toHaveBeenCalledOnce();

    cleanup();
    const cancelProps = renderMenu({ isMetadataScanRunning: true });
    fireEvent.click(screen.getByRole("menuitem", { name: "Scan for changes" }));
    expect(screen.getByRole("menuitemcheckbox", { name: "Include sub-folders" })).toBeDisabled();
    fireEvent.click(screen.getByRole("menuitem", { name: "Cancel scan" }));
    expect(cancelProps.onCancelMetadataScan).toHaveBeenCalledOnce();
    expect(cancelProps.onClose).not.toHaveBeenCalled();
  });

  it("runs a duplicate check with the include-subfolders choice", () => {
    const props = renderMenu({ duplicateIncludeSubfolders: false });
    fireEvent.click(screen.getByRole("menuitem", { name: "Find duplicates" }));
    fireEvent.click(screen.getByRole("menuitem", { name: (name: string) => name === "Start" }));
    expect(props.onCheckDuplicateFiles).toHaveBeenCalledWith(FOLDER_PATH, false);
    expect(props.onClose).toHaveBeenCalledOnce();
  });
});
