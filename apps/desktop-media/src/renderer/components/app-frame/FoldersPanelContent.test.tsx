// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { DesktopPipelineHandlers } from "../../hooks/use-desktop-pipeline-handlers";
import { installWideWindow, isPanelVisible, renderInPanel } from "./app-frame-test-helpers";
import { FoldersPanelContent, type FolderPanelActions } from "./FoldersPanelContent";

const FOLDER = "Library";

function setup(options: { active?: boolean; libraryRoots?: string[] } = {}) {
  const actions = {
    addLibraryFolder: vi.fn<FolderPanelActions["addLibraryFolder"]>(async () => undefined),
    toggleExpand: vi.fn<FolderPanelActions["toggleExpand"]>(async () => undefined),
    openFolder: vi.fn<FolderPanelActions["openFolder"]>(async () => undefined),
    openDashboard: vi.fn<FolderPanelActions["openDashboard"]>(),
    findDuplicates: vi.fn<FolderPanelActions["findDuplicates"]>(),
    removeLibraryFolder: vi.fn<FolderPanelActions["removeLibraryFolder"]>(),
  };
  const pipeline = { handleScanForFileChanges: vi.fn() } as unknown as DesktopPipelineHandlers;
  renderInPanel({
    foldersContent: <FoldersPanelContent active={options.active ?? true} actions={actions} pipeline={pipeline} />,
    preferences: { floatOverPage: true },
    initialState: { libraryRoots: options.libraryRoots ?? [FOLDER], selectedFolder: FOLDER },
  });
  return { actions, pipeline };
}

const folder = (): HTMLElement => screen.getByRole("button", { name: FOLDER });
const isMarked = (): boolean => folder().closest(".bg-tint") !== null;

function openMenuItem(name: string): void {
  fireEvent.contextMenu(folder());
  fireEvent.click(screen.getByRole("menuitem", { name }));
}

describe("FoldersPanelContent", () => {
  beforeAll(installWideWindow);
  afterEach(cleanup);

  it("opens a folder and hides a floating panel", () => {
    const { actions } = setup();
    expect(isPanelVisible()).toBe(true);
    fireEvent.click(folder());
    expect(actions.openFolder.mock.calls).toEqual([[FOLDER]]);
    expect(isPanelVisible()).toBe(false);
  });

  it("keeps the panel when a folder unfolds", () => {
    const { actions } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Expand folder" }));
    expect(actions.toggleExpand.mock.calls).toEqual([[FOLDER]]);
    expect(isPanelVisible()).toBe(true);
  });

  it("hides the panel for the dashboard in the folder menu", () => {
    const { actions } = setup();
    openMenuItem("Dashboard");
    expect(actions.openDashboard.mock.calls).toEqual([[FOLDER]]);
    expect(isPanelVisible()).toBe(false);
  });

  it("hides the panel for the duplicate search in the folder menu", () => {
    const { actions } = setup();
    openMenuItem("Find duplicates");
    fireEvent.click(screen.getByRole("menuitem", { name: (name: string) => name === "Start" }));
    expect(actions.findDuplicates).toHaveBeenCalledOnce();
    expect(isPanelVisible()).toBe(false);
  });

  it("keeps the panel for a scan in the folder menu", () => {
    const { pipeline } = setup();
    openMenuItem("Scan for changes");
    fireEvent.click(screen.getByRole("menuitem", { name: (name: string) => name === "Start" }));
    expect(pipeline.handleScanForFileChanges).toHaveBeenCalledOnce();
    expect(isPanelVisible()).toBe(true);
  });

  it.each([true, false])("marks the selected folder only while Folders is open (%s)", (active) => {
    setup({ active });
    expect(isMarked()).toBe(active);
  });

  it("offers a library folder when there is none", () => {
    const { actions } = setup({ libraryRoots: [] });
    // The other one is in the row of "Folders", which the helper always shows.
    const buttons = screen.getAllByRole("button", { name: "Add library folder" });
    fireEvent.click(buttons.find((button) => button.textContent !== "")!);
    expect(actions.addLibraryFolder).toHaveBeenCalledOnce();
    expect(isPanelVisible()).toBe(true);
  });
});
