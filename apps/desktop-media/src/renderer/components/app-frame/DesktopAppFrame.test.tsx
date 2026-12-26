// @vitest-environment jsdom

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DEFAULT_NAVIGATION_PANEL_SETTINGS } from "../../../shared/navigation-panel-settings";
import type { NavigationActions } from "../../actions/navigation-actions";
import type { DesktopPipelineHandlers } from "../../hooks/use-desktop-pipeline-handlers";
import { INITIAL_NAVIGATION_STATE } from "../../lib/navigation-state";
import {
  DesktopStoreProvider,
  useDesktopStoreApi,
  type DesktopStore,
  type DesktopStoreState,
} from "../../stores/desktop-store";
import type { DesktopNavigationState } from "../../types/navigation-types";
import { installLibraryApi } from "../library-profiles/library-ui-test-helpers";
import { installWideWindow, isPanelVisible, panel } from "./app-frame-test-helpers";
import { DesktopAppFrame } from "./DesktopAppFrame";
import type { FolderPanelActions } from "./FoldersPanelContent";

const READ: Partial<DesktopStoreState> = { persistedSettingsHydrated: true };

function setup(
  options: {
    initialState?: Partial<DesktopStoreState>;
    navigation?: Partial<DesktopNavigationState>;
    navigationActions?: Partial<NavigationActions>;
  } = {},
) {
  const openDestination = vi.fn<NavigationActions["openDestination"]>();
  const openAlbumCreation = vi.fn<NavigationActions["openAlbumCreation"]>();
  const navigationActions = { openDestination, openAlbumCreation, ...options.navigationActions } as unknown as NavigationActions;
  const addLibraryFolder = vi.fn<FolderPanelActions["addLibraryFolder"]>(async () => undefined);
  const folderActions = { addLibraryFolder } as unknown as FolderPanelActions;
  const pipeline = {} as DesktopPipelineHandlers;
  let store: DesktopStore | null = null;
  function Probe(): null {
    store = useDesktopStoreApi();
    return null;
  }
  const tree = (navigation: Partial<DesktopNavigationState> = {}) => (
    <DesktopStoreProvider initialState={options.initialState ?? READ}>
      <Probe />
      <DesktopAppFrame
        navigation={{ ...INITIAL_NAVIGATION_STATE, ...navigation }}
        navigationActions={navigationActions}
        folderActions={folderActions}
        pipeline={pipeline}
      >
        <p>The page</p>
      </DesktopAppFrame>
    </DesktopStoreProvider>
  );
  const view = render(tree(options.navigation));
  return {
    store: () => store!,
    openDestination,
    openAlbumCreation,
    addLibraryFolder,
    navigate: (navigation: Partial<DesktopNavigationState>) => view.rerender(tree(navigation)),
  };
}

const activeLinks = (): Array<string | null> =>
  screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);

describe("DesktopAppFrame", () => {
  beforeAll(installWideWindow);
  beforeEach(() => {
    installLibraryApi();
    // An open smart album unfolds the albums, which load their list.
    Object.assign(window.desktopApi, { listAlbums: async () => ({ rows: [], totalCount: 0 }) });
  });
  afterEach(cleanup);

  it.each(["persistedSettingsHydrated", "settingsReadFailed"] as const)(
    "shows the panel and the page only after the settings were read (%s)",
    (field) => {
      const { store } = setup({ initialState: {} });
      expect(panel()).toBeNull();
      expect(screen.queryByText("The page")).toBeNull();
      act(() => store().setState({ [field]: true }));
      expect(isPanelVisible()).toBe(true);
      expect(screen.getByText("The page")).toBeInTheDocument();
    },
  );

  it("starts with the stored layout and does not write it back", () => {
    const navigationPanel = { ...DEFAULT_NAVIGATION_PANEL_SETTINGS, layout: "icon" as const };
    const { store } = setup({ initialState: { ...READ, navigationPanel } });
    expect(panel()).toHaveAttribute("data-layout", "icon");
    expect(store().getState().navigationPanel).toEqual(navigationPanel);
  });

  it("stores one change for a click on the toggle", () => {
    const { store } = setup();
    const changes: boolean[] = [];
    store().subscribe((state, previous) => {
      if (state.navigationPanel !== previous.navigationPanel) changes.push(state.navigationPanel.visible);
    });
    fireEvent.click(within(panel()).getByRole("button", { name: "Toggle sidebar" }));
    expect(changes).toEqual([false]);
    expect(isPanelVisible()).toBe(false);
  });

  it.each([
    ["AI Media Library", "folders"],
    ["Folders", "folders"],
    ["Albums", "albums"],
    ["People", "people"],
    ["Invoices & Receipts", "invoices-receipts"],
    ["Folder analysis status", "folder-analysis-status"],
    ["Wrongly rotated images", "wrongly-rotated-images"],
    ["Duplicate files", "duplicate-files"],
    ["Settings", "settings"],
  ])("opens the page of %s", (name, id) => {
    const { openDestination } = setup();
    fireEvent.click(screen.getByRole("link", { name }));
    expect(openDestination.mock.calls).toEqual([[{ id }]]);
  });

  it("adds a library folder and creates an album from the rows", () => {
    const { addLibraryFolder, openAlbumCreation } = setup({ initialState: { ...READ, libraryRoots: ["Library"] } });
    fireEvent.click(screen.getByRole("button", { name: "Add library folder" }));
    expect(addLibraryFolder).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Create album" }));
    expect(openAlbumCreation).toHaveBeenCalledOnce();
  });

  it.each<[string, Partial<DesktopNavigationState>]>([
    ["Folders", {}],
    ["Albums", { primarySection: "albums", albumWorkspaceMode: "smart", smartAlbumRootKind: "best-of-year" }],
    [
      "Folder analysis status",
      { insightsSubSection: "folder-analysis-status", mainPaneViewMode: "folderAiSummary", dashboardOpenedFromInsights: true },
    ],
    ["Settings", { primarySection: "settings" }],
  ])("marks only %s while it is open", (name, navigation) => {
    setup({ navigation });
    expect(activeLinks()).toEqual([name]);
  });

  it("opens the list with ALL ALBUMS from another page, and folds it only while the list is open", async () => {
    const openAlbumList = vi.fn<NavigationActions["openAlbumList"]>();
    const { navigate } = setup({
      navigation: { primarySection: "albums", albumWorkspaceMode: "smart", smartAlbumRootKind: "best-of-year" },
      navigationActions: { openAlbumList },
    });
    const allAlbums = await screen.findByRole("button", { name: "ALL ALBUMS" });
    fireEvent.click(allAlbums);
    expect(openAlbumList).toHaveBeenCalledOnce();
    expect(allAlbums).toHaveAttribute("aria-expanded", "true");
    navigate({ primarySection: "albums", albumWorkspaceMode: "list" });
    fireEvent.click(allAlbums);
    expect(openAlbumList).toHaveBeenCalledOnce();
    expect(allAlbums).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the same links when the page changes, so the focus stays", () => {
    const { navigate } = setup();
    const before = screen.getAllByRole("link");
    screen.getByRole("link", { name: "People" }).focus();
    navigate({ primarySection: "people" });
    expect(screen.getAllByRole("link")).toEqual(before);
    expect(screen.getByRole("link", { name: "People" })).toHaveFocus();
  });
});
