import { useRef, type ReactElement, type ReactNode } from "react";
import type { FolderAiSummaryTableModel } from "../../hooks/use-folder-ai-summary-tables";
import type { FolderAiSummaryViewModel } from "../../hooks/use-folder-ai-summary-view-model";
import { useStickyBarMetrics } from "../../hooks/use-sticky-bar-metrics";
import { cn } from "../../lib/cn";
import { SUBFOLDER_DETAIL_TABS, SUMMARY_TABS } from "../../lib/folder-ai-summary-tabs";
import { UI_TEXT } from "../../lib/ui-text";
import { dashboardPaneWidthClass, dashboardStickyCssVars } from "../folder-ai-summary/dashboard-pane-width";
import { ClassicTabs } from "./ClassicTabs";
import { ClassicTitleBar } from "./ClassicTitleBar";
import { DesktopFolderAiFailedList } from "./DesktopFolderAiFailedList";
import { DesktopFolderAiSummaryDashboard } from "./DesktopFolderAiSummaryDashboard";
import { DesktopFolderAiSummaryTable } from "./DesktopFolderAiSummaryTable";
import { DesktopFolderFaceSummaryTable } from "./DesktopFolderFaceSummaryTable";
import { DesktopFolderGeoSummaryTable } from "./DesktopFolderGeoSummaryTable";
import { DesktopFolderQuickScanSummaryTable } from "./DesktopFolderQuickScanSummaryTable";
import { DesktopFolderSpeechSummaryTable } from "./DesktopFolderSpeechSummaryTable";
import { PendingSpinner } from "./SummaryStatusPrimitives";

const backButtonClass =
  "m-0 inline-flex h-8 items-center justify-center rounded-md border border-input bg-secondary px-3 text-sm shadow-none";

/** The table, or its error or spinner while it has no rows. */
function TableFrame({
  table,
  children,
}: {
  table: FolderAiSummaryTableModel<unknown>;
  children: ReactNode;
}): ReactElement {
  if (table.status === "failed") return <p className="m-0 text-sm text-red-400">{table.error}</p>;
  if (table.status === "loading") {
    return (
      <div className="flex min-h-[220px] items-center justify-center" aria-label={UI_TEXT.folderAiSummaryLoading}>
        <PendingSpinner className="h-14 w-14" />
      </div>
    );
  }
  return <>{children}</>;
}

/**
 * "Classic" layout of the folder dashboard: large cards with play icons and the earlier tables.
 * It keeps the look and the status colors that users know. Data and actions come from the model.
 */
export function ClassicFolderAiSummary({ model }: { model: FolderAiSummaryViewModel }): ReactElement {
  const { tabs, failedList, tables, tabsVisible, quickScanBreakdown } = model;
  const { activeTab } = tabs;
  const barRef = useRef<HTMLDivElement>(null);
  const stickyCssVars = dashboardStickyCssVars(useStickyBarMetrics(barRef));

  return (
    <div
      className="relative flex w-full min-w-min max-w-screen-2xl flex-col gap-0 px-5 py-4"
      style={stickyCssVars}
      data-dashboard-layout="classic"
    >
      <ClassicTitleBar
        barRef={barRef}
        heading={model.heading}
        tabs={
          tabsVisible ? (
            <ClassicTabs
              label={UI_TEXT.folderAiAnalysisSummary}
              tabs={SUMMARY_TABS}
              activeId={activeTab}
              onChange={tabs.setActiveTab}
              textClass="text-xl"
            />
          ) : undefined
        }
      />

      {failedList.context ? (
        <div className={cn("mt-4 flex flex-wrap items-center gap-x-3 gap-y-1", dashboardPaneWidthClass)}>
          <button type="button" className={backButtonClass} onClick={failedList.close}>
            {UI_TEXT.folderAiSummaryFailedListBack}
          </button>
          <p className="m-0 text-sm text-muted-foreground">
            {`${failedList.pipelineLabel} - ${failedList.context.folderLabel}`}
          </p>
        </div>
      ) : null}

      {model.error ? <p className="m-0 mt-4 text-red-400">{model.error}</p> : null}

      {model.summaryPending ? (
        <div className={cn("mt-4", dashboardPaneWidthClass)}>
          <DesktopFolderAiSummaryDashboard {...model.dashboard} />
        </div>
      ) : null}

      {tabsVisible && activeTab === "summary" ? (
        <div className={cn("mt-4", dashboardPaneWidthClass)}>
          <DesktopFolderAiSummaryDashboard {...model.dashboard} />
        </div>
      ) : null}
      {tabsVisible && activeTab === "face" ? (
        <TableFrame table={tables.face}>
          <DesktopFolderFaceSummaryTable {...tables.face.props} />
        </TableFrame>
      ) : null}
      {tabsVisible && activeTab === "speech" ? (
        <TableFrame table={tables.speech}>
          <DesktopFolderSpeechSummaryTable {...tables.speech.props} />
        </TableFrame>
      ) : null}
      {tabsVisible && activeTab === "ai" ? (
        <TableFrame table={tables.ai}>
          {quickScanBreakdown ? (
            <>
              <ClassicTabs
                label={UI_TEXT.folderAiSummaryTabAiPipelines}
                tabs={SUBFOLDER_DETAIL_TABS}
                activeId={tabs.subfolderDetailTab}
                onChange={tabs.setSubfolderDetailTab}
                textClass="text-lg"
              />
              <div className="h-3 shrink-0 bg-background" aria-hidden />
            </>
          ) : null}
          {quickScanBreakdown && tabs.subfolderDetailTab === "quick" ? (
            <DesktopFolderQuickScanSummaryTable
              folderPath={model.folderPath}
              breakdown={quickScanBreakdown}
              hasSubfolders={model.hasSubfolders}
            />
          ) : (
            <DesktopFolderAiSummaryTable {...tables.ai.props} />
          )}
        </TableFrame>
      ) : null}
      {tabsVisible && activeTab === "geo" ? (
        <TableFrame table={tables.geo}>
          <DesktopFolderGeoSummaryTable {...tables.geo.props} />
        </TableFrame>
      ) : null}

      {failedList.context ? (
        <DesktopFolderAiFailedList
          loading={failedList.loading}
          error={failedList.error}
          items={failedList.items}
          metaByPath={failedList.metaByPath}
        />
      ) : null}
    </div>
  );
}
