import type { WebContents } from "electron";

const BROWSER_PROTOCOLS = new Set(["http:", "https:"]);

function parseUrl(value: string): URL | null {
  return URL.canParse(value) ? new URL(value) : null;
}

/** Same protocol, host and path. Query and hash do not count, so a reload is allowed. */
export function isAppPageUrl(targetUrl: string, currentUrl: string): boolean {
  const target = parseUrl(targetUrl);
  const current = parseUrl(currentUrl);
  if (!target || !current) return false;
  return (
    target.protocol === current.protocol &&
    target.host === current.host &&
    target.pathname === current.pathname
  );
}

/** The address for the default browser, or null when it must not be opened. */
export function externalBrowserUrl(targetUrl: string, currentUrl: string): string | null {
  const target = parseUrl(targetUrl);
  if (!target || !BROWSER_PROTOCOLS.has(target.protocol)) return null;
  if (target.origin === parseUrl(currentUrl)?.origin) return null;
  return target.href;
}

/**
 * Keeps the window on the app page: web links open in the default browser, and nothing else can
 * replace the page or open a second window.
 */
export function installNavigationGuard(
  webContents: Pick<WebContents, "getURL" | "on" | "setWindowOpenHandler">,
  openExternal: (url: string) => Promise<void>,
): void {
  webContents.setWindowOpenHandler(({ url }) => {
    const externalUrl = externalBrowserUrl(url, webContents.getURL());
    if (externalUrl) {
      openExternal(externalUrl).catch((error: unknown) => {
        console.warn(`[window] could not open ${externalUrl} in the default browser:`, error);
      });
    }
    return { action: "deny" };
  });

  // The Vite dev server reloads with location.reload(), which also fires will-navigate.
  webContents.on("will-navigate", (event) => {
    if (isAppPageUrl(event.url, webContents.getURL())) return;
    event.preventDefault();
    console.warn(`[window] blocked navigation to ${event.url}`);
  });
}
