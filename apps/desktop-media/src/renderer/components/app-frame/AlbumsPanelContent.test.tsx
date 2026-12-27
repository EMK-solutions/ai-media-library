// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { MediaAlbumSummary } from "@emk/shared-contracts";
import type { NavigationActions } from "../../actions/navigation-actions";
import { AlbumsPanelContent } from "./AlbumsPanelContent";
import { installWideWindow, isPanelVisible, renderInPanel } from "./app-frame-test-helpers";

const ALBUM: MediaAlbumSummary = {
  id: "album-a",
  title: "Alpha",
  description: null,
  coverMediaItemId: null,
  coverSourcePath: null,
  coverImageUrl: null,
  coverMediaKind: "image",
  mediaCount: 0,
  locationSummary: null,
  personTags: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function setup(active = true) {
  Object.defineProperty(window, "desktopApi", {
    configurable: true,
    value: { listAlbums: vi.fn(async () => ({ rows: [ALBUM], totalCount: 1 })) },
  });
  const actions = {
    openAlbum: vi.fn<NavigationActions["openAlbum"]>(),
    openSmartAlbum: vi.fn<NavigationActions["openSmartAlbum"]>(),
    openAlbumList: vi.fn<NavigationActions["openAlbumList"]>(),
  };
  renderInPanel({
    albumsContent: (
      <AlbumsPanelContent
        active={active}
        albumListOpen={false}
        smartAlbumKind="best-of-year"
        actions={actions as unknown as NavigationActions}
      />
    ),
    preferences: { floatOverPage: true },
    initialState: { albums: [ALBUM], recentAlbumIds: [ALBUM.id], selectedAlbumId: ALBUM.id },
  });
  return actions;
}

const click = async (name: string): Promise<void> => {
  fireEvent.click(await screen.findByRole("button", { name }));
};

describe("AlbumsPanelContent", () => {
  beforeAll(installWideWindow);
  afterEach(cleanup);

  it("keeps a floating panel when RECENT unfolds, and hides it for an album", async () => {
    const actions = setup();
    await click("RECENT");
    expect(isPanelVisible()).toBe(true);
    await click("Alpha");
    expect(actions.openAlbum.mock.calls).toEqual([["album-a"]]);
    expect(isPanelVisible()).toBe(false);
  });

  it("hides the panel for a smart album", async () => {
    const actions = setup();
    await click("SMART ALBUMS");
    expect(isPanelVisible()).toBe(true);
    await click("Best of Year");
    expect(actions.openSmartAlbum.mock.calls).toEqual([["best-of-year"]]);
    expect(isPanelVisible()).toBe(false);
  });

  it("hides the panel for the album list", async () => {
    const actions = setup();
    await click("ALL ALBUMS");
    expect(actions.openAlbumList).toHaveBeenCalledOnce();
    expect(isPanelVisible()).toBe(false);
  });

  it.each([true, false])("marks the open album only while Albums is open (%s)", async (active) => {
    setup(active);
    await click("RECENT");
    expect((await screen.findByRole("button", { name: "Alpha" })).classList.contains("bg-tint")).toBe(active);
    await click("SMART ALBUMS");
    expect((await screen.findByRole("button", { name: "Best of Year" })).classList.contains("bg-tint")).toBe(active);
  });
});
