// @vitest-environment jsdom

import { StrictMode } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDesktopStore, type DesktopStore } from "../stores/desktop-store";
import { useRecentAlbumsPersistence } from "./use-recent-albums-persistence";

const DEFAULT_KEY = "desktop-media.recentAlbumIds.v1";
const OTHER_KEY = `${DEFAULT_KEY}.lib-1`;

const getOpenLibraryId = vi.fn<() => Promise<string | null>>();

function setup(strict = false): { store: DesktopStore; unmount: () => void } {
  const store = createDesktopStore();
  const { unmount } = renderHook(() => useRecentAlbumsPersistence(store), {
    wrapper: strict ? StrictMode : undefined,
  });
  return { store, unmount };
}

/** Lets the answer for the open library arrive. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function stored(key: string): unknown {
  return JSON.parse(window.localStorage.getItem(key) ?? "null");
}

describe("useRecentAlbumsPersistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(DEFAULT_KEY, '["a","b"]');
    getOpenLibraryId.mockReset();
    vi.stubGlobal("desktopApi", { libraryProfiles: { getOpenLibraryId } });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([false, true])("reads and writes today's key in the default library (Strict Mode: %s)", async (strict) => {
    getOpenLibraryId.mockResolvedValue("default");
    const { store } = setup(strict);
    await settle();
    expect(store.getState().recentAlbumIds).toEqual(["a", "b"]);

    act(() => store.getState().markAlbumUsed("c"));
    expect(stored(DEFAULT_KEY)).toEqual(["c", "a", "b"]);
    expect(window.localStorage).toHaveLength(1);
  });

  it("uses only its own key in another library", async () => {
    window.localStorage.setItem(OTHER_KEY, '["x"]');
    getOpenLibraryId.mockResolvedValue("lib-1");
    const { store } = setup();
    await settle();
    expect(store.getState().recentAlbumIds).toEqual(["x"]);

    act(() => store.getState().markAlbumUsed("y"));
    expect(stored(OTHER_KEY)).toEqual(["y", "x"]);
    expect(stored(DEFAULT_KEY)).toEqual(["a", "b"]);
  });

  it.each<[string, () => Promise<string | null>]>([
    ["there is no answer yet", () => new Promise(() => undefined)],
    ["the open library is unknown", () => Promise.resolve(null)],
    ["the request fails", () => Promise.reject(new Error("no handler"))],
  ])("does not touch the storage when %s", async (_label, answer) => {
    getOpenLibraryId.mockImplementation(answer);
    const getItem = vi.spyOn(Storage.prototype, "getItem");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const { store } = setup();
    await settle();
    act(() => store.getState().markAlbumUsed("c"));

    expect(store.getState().recentAlbumIds).toEqual(["c"]);
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it.each([false, true])("keeps an album opened during the wait first (Strict Mode: %s)", async (strict) => {
    getOpenLibraryId.mockResolvedValue("default");
    const { store } = setup(strict);
    act(() => store.getState().markAlbumUsed("b"));
    await settle();
    expect(store.getState().recentAlbumIds).toEqual(["b", "a"]);
    expect(stored(DEFAULT_KEY)).toEqual(["b", "a"]);
  });

  it("ignores an answer after unmount and stops writing", async () => {
    getOpenLibraryId.mockResolvedValue("default");
    const early = setup();
    early.unmount();
    await settle();
    expect(early.store.getState().recentAlbumIds).toEqual([]);

    const late = setup();
    await settle();
    late.unmount();
    late.store.getState().markAlbumUsed("c");
    expect(stored(DEFAULT_KEY)).toEqual(["a", "b"]);
  });
});
