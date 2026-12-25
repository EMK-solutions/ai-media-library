// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRecentAlbumIds, recentAlbumsStorageKey, writeRecentAlbumIds } from "./recent-albums-storage";

const KEY = "desktop-media.recentAlbumIds.v1";

describe("recent-albums-storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the existing key for the default library and adds the ID for others", () => {
    expect(recentAlbumsStorageKey("default")).toBe(KEY);
    expect(recentAlbumsStorageKey("lib-1")).toBe(`${KEY}.lib-1`);
  });

  it("reads what it wrote, as a JSON array", () => {
    writeRecentAlbumIds(KEY, ["a", "b"]);
    expect(window.localStorage.getItem(KEY)).toBe('["a","b"]');
    expect(readRecentAlbumIds(KEY)).toEqual(["a", "b"]);
  });

  it.each([
    ["missing", null],
    ["empty", ""],
    ["damaged", '["a"'],
    ["null", "null"],
    ["an object", '{"a":1}'],
    ["a string", '"a"'],
  ])("returns an empty list when the value is %s", (_label, value) => {
    if (value !== null) window.localStorage.setItem(KEY, value);
    expect(readRecentAlbumIds(KEY)).toEqual([]);
  });

  it("skips entries that are not strings", () => {
    window.localStorage.setItem(KEY, '["a",1,null,{"id":"x"},"b"]');
    expect(readRecentAlbumIds(KEY)).toEqual(["a", "b"]);
  });

  it("does not throw when the storage fails", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(() => writeRecentAlbumIds(KEY, ["a"])).not.toThrow();
    expect(setItem).toHaveBeenCalledOnce();
    expect(readRecentAlbumIds(KEY)).toEqual([]);
  });
});
