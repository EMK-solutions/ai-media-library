import { RefreshCw, X } from "lucide-react";
import type { ReactElement, Ref } from "react";
import type { FolderAiSummaryViewModel } from "../../hooks/use-folder-ai-summary-view-model";
import { cn } from "../../lib/cn";
import { SUMMARY_TABS } from "../../lib/folder-ai-summary-tabs";
import { UI_TEXT } from "../../lib/ui-text";
import { dashboardPaneWidthClass } from "../folder-ai-summary/dashboard-pane-width";
import { ClassicTabs } from "./ClassicTabs";
import { PendingSpinner } from "./SummaryStatusPrimitives";

const iconBtnClass =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-input bg-secondary p-0 shadow-none";

/** Sticky title bar. It is as wide as the page, so a wide table never shows beside it. */
export function ClassicTitleBar({
  model,
  barRef,
}: {
  model: FolderAiSummaryViewModel;
  barRef: Ref<HTMLDivElement>;
}): ReactElement {
  return (
    <div
      ref={barRef}
      data-summary-title-bar=""
      className="sticky top-0 z-20 -mx-5 bg-background px-5"
    >
      <div className={cn("sticky left-5 border-b border-border", dashboardPaneWidthClass)}>
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 pt-1">
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-lg">{model.title}</h2>
            <p className="m-0 mt-1 break-all text-sm text-muted-foreground">{model.folderPath}</p>
            {model.updatedText ? (
              <p className="m-0 mt-1 text-xs text-muted-foreground" title={UI_TEXT.folderAiSummaryCacheAgeHint}>
                {model.updatedText}
              </p>
            ) : null}
          </div>
          <div className="inline-flex shrink-0 items-center gap-2">
            <button
              type="button"
              className={cn(iconBtnClass, "disabled:cursor-wait")}
              disabled={model.refreshing}
              onClick={model.onRefresh}
              aria-label={UI_TEXT.folderAiSummaryRefresh}
              title={UI_TEXT.folderAiSummaryRefresh}
            >
              {model.refreshing ? (
                <PendingSpinner className="h-[18px] w-[18px]" />
              ) : (
                <RefreshCw size={18} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className={iconBtnClass}
              onClick={model.onClose}
              aria-label={UI_TEXT.folderAiSummaryBack}
              title={UI_TEXT.folderAiSummaryBack}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        {model.tabsVisible ? (
          <>
            <ClassicTabs
              label={UI_TEXT.folderAiAnalysisSummary}
              tabs={SUMMARY_TABS}
              activeId={model.tabs.activeTab}
              onChange={model.tabs.setActiveTab}
              textClass="text-xl"
            />
            {/* Belongs to the bar, so rows never show between the tabs and the table head. */}
            <div className="h-3 shrink-0 bg-background" aria-hidden />
          </>
        ) : null}
      </div>
    </div>
  );
}
