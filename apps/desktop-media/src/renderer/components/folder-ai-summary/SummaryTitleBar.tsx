import type { ReactElement, ReactNode, Ref } from "react";
import { cn } from "../../lib/cn";
import { PageHeader } from "../ui/page-header";
import { dashboardPaneWidthClass } from "./dashboard-pane-width";

/**
 * Sticky bar of the dashboard with its tabs or the heading of a detail. The bar is as wide as the page, so it
 * covers a wide table that scrolls under it. Its content is only as wide as the window and does not move
 * sideways. The bar stays mounted without content, because `useStickyBarMetrics` measures it.
 */
export function SummaryTitleBar({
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
    <div
      ref={barRef}
      data-summary-title-bar=""
      className={cn(
        "sticky top-0 z-20 -mx-5 bg-background",
        hasContent && "px-5 pt-1",
        hasContent && !tabs && "border-b border-border",
      )}
    >
      {hasContent ? (
        <div className={cn("sticky left-5", dashboardPaneWidthClass)}>
          {heading ? <PageHeader level={2} className="py-2" title={heading} /> : null}
          {tabs}
          {/* Belongs to the bar, so rows never show between the tabs and the table head. */}
          {tabs ? <div className="h-3" aria-hidden="true" /> : null}
        </div>
      ) : null}
    </div>
  );
}
