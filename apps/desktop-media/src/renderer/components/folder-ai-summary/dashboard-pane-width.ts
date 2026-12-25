import type { CSSProperties } from "react";
import type { StickyBarMetrics } from "../../hooks/use-sticky-bar-metrics";

/**
 * Width of the visible page, for everything on the dashboard that is not a table. A wide table
 * makes the page itself wider than the window. `--folder-ai-pane-width` is set by `dashboardStickyCssVars`, 96rem is
 * its largest width, and 2.5rem is its side padding.
 */
export const dashboardPaneWidthClass = "w-[calc(min(var(--folder-ai-pane-width,100%),96rem)-2.5rem)]";

/** For the root of a dashboard layout: where a sticky table head stops, and the width of the visible page. */
export function dashboardStickyCssVars({ barHeightPx, paneWidthPx }: StickyBarMetrics): CSSProperties {
  return {
    ["--folder-ai-sticky-stack-offset" as string]: `${barHeightPx}px`,
    ["--folder-ai-pane-width" as string]: paneWidthPx === null ? "100%" : `${paneWidthPx}px`,
  };
}
