import { RefreshCw, X } from "lucide-react";
import type { ReactElement, ReactNode, Ref } from "react";
import { cn } from "../../lib/cn";
import { UI_TEXT } from "../../lib/ui-text";
import { buttonClass } from "../ui/button-class";
import { PageHeader } from "../ui/page-header";
import { dashboardPaneWidthClass } from "./dashboard-pane-width";
import { PendingSpinner } from "./SummaryStatusPrimitives";

/**
 * Sticky title bar of the dashboard. The bar is as wide as the page, so it covers a wide table that
 * scrolls under it. Its content is only as wide as the window and does not move sideways.
 */
export function SummaryTitleBar({
  title,
  folderPath,
  updatedText,
  updatedHint,
  refreshing,
  refreshDisabled,
  onRefresh,
  onClose,
  tabs,
  barRef,
}: {
  title: string;
  folderPath: string;
  updatedText: string | null;
  updatedHint: string;
  refreshing: boolean;
  refreshDisabled: boolean;
  onRefresh: () => void;
  onClose: () => void;
  tabs?: ReactNode;
  barRef: Ref<HTMLDivElement>;
}): ReactElement {
  const iconButtonClass = buttonClass({ variant: "ghost", size: "icon" });
  return (
    <div
      ref={barRef}
      data-summary-title-bar=""
      className={cn("sticky top-0 z-20 -mx-5 bg-background px-5 pt-3", !tabs && "border-b border-border")}
    >
      <div className={cn("sticky left-5", dashboardPaneWidthClass)}>
        <PageHeader
          level={2}
          className="pb-2"
          title={title}
          description={
            <div className="text-xs">
              <div className="break-all">{folderPath}</div>
              {updatedText ? <div title={updatedHint}>{updatedText}</div> : null}
            </div>
          }
          actions={
            <>
              <button
                type="button"
                className={cn(iconButtonClass, "disabled:cursor-wait")}
                disabled={refreshDisabled}
                onClick={onRefresh}
                aria-label={UI_TEXT.folderAiSummaryRefresh}
                title={UI_TEXT.folderAiSummaryRefresh}
              >
                {refreshing ? <PendingSpinner className="size-4" /> : <RefreshCw size={16} aria-hidden="true" />}
              </button>
              <button
                type="button"
                className={iconButtonClass}
                onClick={onClose}
                aria-label={UI_TEXT.folderAiSummaryBack}
                title={UI_TEXT.folderAiSummaryBack}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </>
          }
        />
        {tabs}
        {/* Belongs to the bar, so rows never show between the tabs and the table head. */}
        {tabs ? <div className="h-3" aria-hidden="true" /> : null}
      </div>
    </div>
  );
}
