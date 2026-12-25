import type { WebContents } from "electron";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { externalBrowserUrl, installNavigationGuard, isAppPageUrl } from "./navigation-guard";

const BUILT_PAGE = "file:///C:/App%20Dir/dist-renderer/index.html";
const DEV_PAGE = "http://localhost:5174/";
const WEB_PAGE = "https://example.com/license";

describe("isAppPageUrl", () => {
  it.each([BUILT_PAGE, DEV_PAGE])("accepts the page itself, with or without hash and query: %s", (page) => {
    for (const suffix of ["", "#top", "?a=1", "?a=1#top"]) {
      expect(isAppPageUrl(`${page}${suffix}`, page)).toBe(true);
      expect(isAppPageUrl(page, `${page}${suffix}`)).toBe(true);
    }
  });

  it.each([
    ["file:///C:/folders", BUILT_PAGE],
    ["file:///C:/App%20Dir/dist-renderer/other.html", BUILT_PAGE],
    ["http://localhost:5174/folders", DEV_PAGE],
    ["http://localhost:5175/", DEV_PAGE],
    [WEB_PAGE, BUILT_PAGE],
    [WEB_PAGE, DEV_PAGE],
    ["about:blank", BUILT_PAGE],
    ["not a url", BUILT_PAGE],
    [BUILT_PAGE, ""],
    ["", ""],
  ])("refuses %s on %s", (target, current) => {
    expect(isAppPageUrl(target, current)).toBe(false);
  });
});

describe("externalBrowserUrl", () => {
  it.each([BUILT_PAGE, DEV_PAGE])("returns web addresses on %s", (page) => {
    expect(externalBrowserUrl(WEB_PAGE, page)).toBe(WEB_PAGE);
    expect(externalBrowserUrl("http://example.com/a?b=1#c", page)).toBe("http://example.com/a?b=1#c");
  });

  it("returns null for the app's own origin in dev", () => {
    expect(externalBrowserUrl("http://localhost:5174/folders", DEV_PAGE)).toBeNull();
  });

  it.each([
    "file:///C:/folders",
    "javascript:alert(1)",
    "data:text/html,hello",
    "mailto:someone@example.com",
    "ms-settings:display",
    "not a url",
  ])("returns null for %s", (target) => {
    expect(externalBrowserUrl(target, BUILT_PAGE)).toBeNull();
    expect(externalBrowserUrl(target, DEV_PAGE)).toBeNull();
  });
});

type GuardedWebContents = Parameters<typeof installNavigationGuard>[0];
type WindowOpenHandler = Parameters<WebContents["setWindowOpenHandler"]>[0];
type NavigateListener = (event: { url: string; preventDefault: () => void }) => void;

function setupGuard(currentUrl: string, openExternal = vi.fn(async (_url: string): Promise<void> => {})) {
  let windowOpenHandler: WindowOpenHandler | undefined;
  const listeners = new Map<string, NavigateListener>();
  const webContents = {
    getURL: () => currentUrl,
    setWindowOpenHandler: (handler: WindowOpenHandler) => {
      windowOpenHandler = handler;
    },
    on: (eventName: string, listener: NavigateListener) => {
      listeners.set(eventName, listener);
    },
  } as unknown as GuardedWebContents;
  installNavigationGuard(webContents, openExternal);

  return {
    openExternal,
    openWindow: (url: string) => windowOpenHandler?.({ url } as Parameters<WindowOpenHandler>[0]),
    navigate: (url: string) => {
      const preventDefault = vi.fn();
      listeners.get("will-navigate")?.({ url, preventDefault });
      return preventDefault;
    },
  };
}

describe("installNavigationGuard", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("denies a new window and opens a web address once in the browser", () => {
    const guard = setupGuard(BUILT_PAGE);
    expect(guard.openWindow(WEB_PAGE)).toEqual({ action: "deny" });
    expect(guard.openExternal.mock.calls).toEqual([[WEB_PAGE]]);
  });

  it.each([
    ["file:///C:/folders", BUILT_PAGE],
    ["http://localhost:5174/folders", DEV_PAGE],
  ])("denies a new window for the in-app path %s and opens nothing", (target, page) => {
    const guard = setupGuard(page);
    expect(guard.openWindow(target)).toEqual({ action: "deny" });
    expect(guard.openExternal).not.toHaveBeenCalled();
  });

  it("logs a browser that cannot be opened", async () => {
    const guard = setupGuard(
      BUILT_PAGE,
      vi.fn(async (_url: string): Promise<void> => {
        throw new Error("no browser");
      }),
    );
    expect(guard.openWindow(WEB_PAGE)).toEqual({ action: "deny" });
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalledOnce());
  });

  it.each([BUILT_PAGE, DEV_PAGE])("lets %s reload", (page) => {
    const guard = setupGuard(page);
    expect(guard.navigate(page)).not.toHaveBeenCalled();
    expect(guard.openExternal).not.toHaveBeenCalled();
  });

  it.each([
    ["file:///C:/folders", BUILT_PAGE],
    ["file:///C:/Photos/dropped.jpg", BUILT_PAGE],
    ["http://localhost:5174/folders", DEV_PAGE],
    [WEB_PAGE, BUILT_PAGE],
  ])("blocks navigation to %s and opens nothing", (target, page) => {
    const guard = setupGuard(page);
    expect(guard.navigate(target)).toHaveBeenCalledOnce();
    expect(guard.openExternal).not.toHaveBeenCalled();
  });
});
