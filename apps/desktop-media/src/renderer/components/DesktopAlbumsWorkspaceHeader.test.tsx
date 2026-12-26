// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { type ComponentProps, type ReactElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_THUMBNAIL_QUICK_FILTERS } from "@emk/media-metadata-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DesktopStoreProvider, useDesktopStoreApi } from "../stores/desktop-store";
import { DesktopAlbumsWorkspaceHeader } from "./DesktopAlbumsWorkspaceHeader";

type HeaderProps = ComponentProps<typeof DesktopAlbumsWorkspaceHeader>;

function Header(props: Partial<HeaderProps>): ReactElement {
  return (
    <DesktopAlbumsWorkspaceHeader
      store={useDesktopStoreApi()}
      showingSmart={false}
      showingDetail={false}
      showingCreate={false}
      openSmartAlbumTitle={null}
      selectedAlbumTitle={null}
      activeSmartAlbumKind={null}
      smartAlbumRootKind="country-year-area"
      smartFiltersOpen={false}
      smartFiltersActiveCount={0}
      onSmartFiltersOpenChange={vi.fn()}
      randomizeEnabled={false}
      onRandomizeEnabledChange={vi.fn()}
      onRandomizeRefresh={vi.fn()}
      onBackToSmartRoot={vi.fn()}
      onBackToList={vi.fn()}
      onModeChange={vi.fn()}
      newTitle=""
      onNewTitleChange={vi.fn()}
      onCreate={vi.fn()}
      searchControlsOpen={false}
      onSearchControlsOpenChange={vi.fn()}
      albumListSearchFiltersActiveCount={0}
      viewMode="grid"
      albumQuickFiltersActiveCount={0}
      albumQuickFilters={DEFAULT_THUMBNAIL_QUICK_FILTERS}
      onAlbumQuickFiltersChange={vi.fn()}
      {...props}
    />
  );
}

function renderHeader(props: Partial<HeaderProps>): string[] {
  render(
    <DesktopStoreProvider>
      <Header {...props} />
    </DesktopStoreProvider>,
  );
  return screen.queryAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent ?? "");
}

afterEach(cleanup);

describe("DesktopAlbumsWorkspaceHeader", () => {
  it("offers search and Create album for the list", () => {
    const onModeChange = vi.fn();
    expect(renderHeader({ onModeChange })).toEqual(["Show album search", "Create album"]);
    expect(screen.queryByRole("heading")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Create album" }));
    expect(onModeChange).toHaveBeenCalledExactlyOnceWith("create");
  });

  it("shows only the form in an empty library", () => {
    const onCreate = vi.fn();
    expect(renderHeader({ inlineAlbumCreateInListHeader: true, onCreate })).toEqual(["Create"]);
    fireEvent.keyDown(screen.getByPlaceholderText("New album title"), { key: "Enter" });
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it("shows the form with a way back while an album is created", () => {
    const onModeChange = vi.fn();
    expect(renderHeader({ showingCreate: true, onModeChange })).toEqual(["Back to albums", "Create"]);
    expect(screen.queryByRole("heading")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to albums" }));
    expect(onModeChange).toHaveBeenCalledExactlyOnceWith("list");
  });

  it("offers filters, both views and the way back for an album", () => {
    const onBackToList = vi.fn();
    expect(renderHeader({ showingDetail: true, selectedAlbumTitle: "Summer", onBackToList })).toEqual([
      "Open filters",
      "Grid view",
      "List view",
      "Back to albums",
    ]);
    expect(screen.queryByText("Summer")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to albums" }));
    expect(onBackToList).toHaveBeenCalledOnce();
  });

  it("forgets the open filters when the album is left", () => {
    const header = (showingDetail: boolean): ReactElement => (
      <DesktopStoreProvider>
        <Header showingDetail={showingDetail} selectedAlbumTitle="Summer" />
      </DesktopStoreProvider>
    );
    const { rerender } = render(header(true));
    fireEvent.click(screen.getByRole("button", { name: "Open filters" }));
    expect(screen.getByTestId("desktop-quick-filters-menu")).toBeVisible();
    rerender(header(false));
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(true);
    rerender(header(true));
    expect(screen.queryByTestId("desktop-quick-filters-menu")).toBeNull();
  });

  it.each(["country-year-area", "country-area-city", "best-of-year"] as const)("offers only filters for %s", (root) => {
    expect(renderHeader({ showingSmart: true, smartAlbumRootKind: root })).toEqual(["Show filters"]);
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("offers nothing for AI countries", () => {
    expect(renderHeader({ showingSmart: true, smartAlbumRootKind: "ai-countries" })).toEqual([]);
  });

  it.each(["best-of-person-people", "best-of-people-group"] as const)("offers a random order for %s", (kind) => {
    expect(renderHeader({ showingSmart: true, smartAlbumRootKind: kind, activeSmartAlbumKind: kind })).toEqual([
      "Show filters",
      "Randomize",
      "Refresh randomized order",
    ]);
    expect(screen.getByRole("button", { name: "Refresh randomized order" })).toBeDisabled();
  });

  it("names an open year in the page, with a way back", () => {
    const onBackToSmartRoot = vi.fn();
    const buttons = renderHeader({
      showingSmart: true,
      smartAlbumRootKind: "best-of-year",
      activeSmartAlbumKind: "best-of-year",
      openSmartAlbumTitle: "Best of 2024",
      randomizeEnabled: true,
      onBackToSmartRoot,
    });
    expect(buttons).toEqual(["Show filters", "Randomize", "Refresh randomized order", "Back to smart albums"]);
    expect(screen.getByRole("button", { name: "Refresh randomized order" })).toBeEnabled();
    expect(screen.getByRole("heading", { level: 2, name: "Best of 2024" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Back to smart albums" }));
    expect(onBackToSmartRoot).toHaveBeenCalledOnce();
  });

  it.each([
    ["country-area-city", ["Show filters", "Back to smart albums"]],
    ["ai-countries", ["Back to smart albums"]],
  ] as const)("names an open place of %s in the page", (root, expected) => {
    const buttons = renderHeader({
      showingSmart: true,
      smartAlbumRootKind: root,
      activeSmartAlbumKind: "place",
      openSmartAlbumTitle: "Switzerland > Bern",
    });
    expect(buttons).toEqual(expected);
    expect(screen.getByRole("heading", { level: 2, name: "Switzerland > Bern" })).toBeVisible();
  });
});
