// @vitest-environment jsdom

import type { ComponentProps, ReactElement } from "react";
import { StrictMode, useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_THUMBNAIL_QUICK_FILTERS } from "@emk/media-metadata-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DesktopPipelineHandlers } from "../hooks/use-desktop-pipeline-handlers";
import { DesktopStoreProvider, useDesktopStoreApi } from "../stores/desktop-store";
import { DesktopMainToolbar } from "./DesktopMainToolbar";

vi.mock("./DesktopFolderAiPipelineStrip", () => ({
  DesktopFolderAiPipelineStrip: ({ folderPath }: { folderPath: string | null }) => (
    <div data-testid="strip">{folderPath}</div>
  ),
}));

const FOLDER = "/media/photos";

type ToolbarProps = ComponentProps<typeof DesktopMainToolbar>;

function Toolbar(props: Partial<ToolbarProps>): ReactElement {
  const store = useDesktopStoreApi();
  const [quickFilters, setQuickFilters] = useState(DEFAULT_THUMBNAIL_QUICK_FILTERS);
  return (
    <DesktopMainToolbar
      store={store}
      quickFiltersActiveCount={0}
      mediaItemsLength={0}
      filteredMediaItemsLength={0}
      semanticModeActive={false}
      displaySemanticResultsCount={0}
      filteredDisplaySemanticResultsCount={0}
      selectedFolder={null}
      onOpenFolderAiSummary={vi.fn()}
      mediaImagesCount={0}
      mediaVideosCount={0}
      aiPipelineStripRefreshKey=""
      semanticPanelOpen={false}
      quickFilters={quickFilters}
      setQuickFilters={setQuickFilters}
      viewMode="grid"
      setMainPaneViewMode={vi.fn()}
      pipeline={{} as DesktopPipelineHandlers}
      onTvBroadcastClick={vi.fn()}
      {...props}
    />
  );
}

function show(props: Partial<ToolbarProps> = {}): void {
  render(
    <DesktopStoreProvider>
      <Toolbar {...props} />
    </DesktopStoreProvider>,
  );
}

const buttons = (): Array<string | null> =>
  screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
const press = (name: string): void => {
  // Like a real press: the outside listener hears the press before the button hears the click.
  fireEvent.mouseDown(screen.getByRole("button", { name }));
  fireEvent.click(screen.getByRole("button", { name }));
};
const filters = (): HTMLElement | null => screen.queryByTestId("desktop-quick-filters-menu");
const more = (): HTMLElement | null => screen.queryByText("Image edit suggestions");

describe("DesktopMainToolbar", () => {
  beforeEach(() => {
    Object.assign(window, { desktopApi: {} });
  });
  afterEach(cleanup);

  it("shows the actions in their order without a folder, and no row in the page", () => {
    show({ tvBroadcastEnabled: true });
    expect(buttons()).toEqual(["Open AI search", "Open filters", "Grid view", "List view", "More actions"]);
    expect(screen.queryByTestId("strip")).toBeNull();
  });

  it("offers the TV only when it is enabled and a folder is open", () => {
    show({ selectedFolder: FOLDER });
    expect(screen.queryByTestId("desktop-tv-broadcast-trigger")).toBeNull();
    cleanup();
    show({ selectedFolder: FOLDER, tvBroadcastEnabled: true });
    expect(screen.getByTestId("desktop-tv-broadcast-trigger")).toBeTruthy();
    expect(buttons().at(-1)).toBe("More actions");
  });

  it("shows the status of the folder, and the filter count only with an active filter", () => {
    show({ selectedFolder: FOLDER, mediaItemsLength: 9, filteredMediaItemsLength: 4 });
    expect(screen.getByTestId("strip").textContent).toBe(FOLDER);
    expect(screen.queryByText(/4\/9/)).toBeNull();
    cleanup();
    show({ quickFiltersActiveCount: 1, mediaItemsLength: 9, filteredMediaItemsLength: 4 });
    expect(screen.getByText(/4\/9/)).toBeTruthy();
  });

  it("keeps one of the two menus open", () => {
    show();
    press("Open filters");
    expect(filters()).not.toBeNull();
    press("More actions");
    expect(filters()).toBeNull();
    expect(more()).not.toBeNull();
    press("Open filters");
    expect(more()).toBeNull();
    expect(filters()).not.toBeNull();
  });

  it.each([
    ["Open filters", filters],
    ["More actions", more],
  ])("forgets the open menu of %s when the page is left", (name, menu) => {
    const page = (visible: boolean): ReactElement => (
      <StrictMode>
        <DesktopStoreProvider>{visible ? <Toolbar /> : null}</DesktopStoreProvider>
      </StrictMode>
    );
    const { rerender } = render(page(true));
    press(name);
    expect(menu()).not.toBeNull();
    rerender(page(false));
    // `false` would mean that a listener of the toolbar took the key.
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(true);
    rerender(page(true));
    expect(menu()).toBeNull();
  });

  it("closes an open menu with its button and with Escape", () => {
    show();
    press("More actions");
    press("More actions");
    expect(more()).toBeNull();
    press("More actions");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(more()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "More actions" }));
  });
});
