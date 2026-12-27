import type { ReactElement, ReactNode, Ref } from "react";
import { cn } from "../../lib/cn";
import { dashboardPaneWidthClass } from "../folder-ai-summary/dashboard-pane-width";

/**
 * Sticky bar with the tabs or the heading of a detail. It is as wide as the page, so a wide table never shows
 * beside it. It stays mounted without content, because `useStickyBarMetrics` measures it.
 */
export function ClassicTitleBar({
  heading,
  tabs,
  barRef,
}: {
  heading: string | null;
  tabs?: ReactNode;
  barRef: Ref<HTMLDivElement>;
}): ReactElement {
  const hasContent = Boolean(heading || tabs);
  return (
    <div ref={barRef} data-summary-title-bar="" className={cn("sticky top-0 z-20 -mx-5 bg-background", hasContent && "px-5")}>
      {hasContent ? (
        <div className={cn("sticky left-5 border-b border-border", dashboardPaneWidthClass)}>
          {heading ? <h2 className="m-0 pb-3 pt-1 text-lg">{heading}</h2> : null}
          {tabs}
          {/* Belongs to the bar, so rows never show between the tabs and the table head. */}
          {tabs ? <div className="h-3 shrink-0 bg-background" aria-hidden /> : null}
        </div>
      ) : null}
    </div>
  );
}
