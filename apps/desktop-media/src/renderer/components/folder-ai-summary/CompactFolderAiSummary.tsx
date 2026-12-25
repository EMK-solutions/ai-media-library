import { useRef, type ReactElement, type ReactNode } from "react";
import type { FolderAiSummaryTableModel } from "../../hooks/use-folder-ai-summary-tables";
import type { FolderAiSummaryViewModel } from "../../hooks/use-folder-ai-summary-view-model";
import { useStickyBarMetrics } from "../../hooks/use-sticky-bar-metrics";
import { cn } from "../../lib/cn";
import { SUBFOLDER_DETAIL_TABS, SUMMARY_TABS } from "../../lib/folder-ai-summary-tabs";
import { UI_TEXT } from "../../lib/ui-text";
import { DesktopFolderAiFailedList } from "../DesktopFolderAiFailedList";
import { DesktopFolderAiSummaryTable } from "../DesktopFolderAiSummaryTable";
import { DesktopFolderFaceSummaryTable } from "../DesktopFolderFaceSummaryTable";
import { DesktopFolderGeoSummaryTable } from "../DesktopFolderGeoSummaryTable";
import { DesktopFolderQuickScanSummaryTable } from "../DesktopFolderQuickScanSummaryTable";
import { DesktopFolderSpeechSummaryTable } from "../DesktopFolderSpeechSummaryTable";
import { buttonClass } from "../ui/button-class";
import { Notice } from "../ui/notice";
import { TabList, tabPanelProps } from "../ui/tab-list";
import { dashboardPaneWidthClass, dashboardStickyCssVars } from "./dashboard-pane-width";
import { DesktopFolderAiSummaryDashboard } from "./DesktopFolderAiSummaryDashboard";
import { PendingSpinner } from "./SummaryStatusPrimitives";
import { SummaryTitleBar } from "./SummaryTitleBar";

const PANEL_ID = "folder-dashboard-panel";
const DETAIL_PANEL_ID = "folder-dashboard-detail-panel";

/** The table, or its error or spinner while it has no rows. */
function TableFrame({
  table,
  children,
}: {
  table: FolderAiSummaryTableModel<unknown>;
  children: ReactNode;
}): ReactElement {
  if (table.status === "failed") {
    return (
      <Notice tone="failed" className={dashboardPaneWidthClass}>
        {table.error}
      </Notice>
    );
  }
  if (table.status === "loading") {
    return (
      <div
        className={cn("flex min-h-[220px] items-center justify-center", dashboardPaneWidthClass)}
        aria-label={UI_TEXT.folderAiSummaryLoading}
      >
        <PendingSpinner className="size-8" />
      </div>
    );
  }
  return <>{children}</>;
}

/** "Compact cards" layout of the folder dashboard. The other one is `ClassicFolderAiSummary`. */
export function CompactFolderAiSummary({ model }: { model: FolderAiSummaryViewModel }): ReactElement {
  const { tabs, failedList, tables, tabsVisible, quickScanBreakdown } = model;
  const { activeTab } = tabs;
  const barRef = useRef<HTMLDivElement>(null);
  const stickyCssVars = dashboardStickyCssVars(useStickyBarMetrics(barRef));

  return (
    <div
      className="relative flex w-full min-w-min max-w-screen-2xl flex-col px-5 pb-4"
      style={stickyCssVars}
      data-dashboard-layout="compact"
    >
      <SummaryTitleBar
        barRef={barRef}
        title={model.title}
        folderPath={model.folderPath}
        updatedText={model.updatedText}
        updatedHint={UI_TEXT.folderAiSummaryCacheAgeHint}
        refreshing={model.refreshing}
        refreshDisabled={model.refreshing}
        onRefresh={model.onRefresh}
        onClose={model.onClose}
        tabs={
          tabsVisible ? (
            <TabList
              label={UI_TEXT.folderAiAnalysisSummary}
              tabs={SUMMARY_TABS}
              activeId={activeTab}
              onChange={tabs.setActiveTab}
              panelId={PANEL_ID}
            />
          ) : undefined
        }
      />

      {failedList.context ? (
        <div className={cn("my-3 flex flex-wrap items-center gap-x-3 gap-y-1", dashboardPaneWidthClass)}>
          <button type="button" className={buttonClass()} onClick={failedList.close}>
            {UI_TEXT.folderAiSummaryFailedListBack}
          </button>
          <p className="m-0 text-sm text-muted-foreground">
            {`${failedList.pipelineLabel} - ${failedList.context.folderLabel}`}
          </p>
        </div>
      ) : null}

      {model.error ? (
        <Notice tone="failed" className={cn("mt-4", dashboardPaneWidthClass)}>
          {model.error}
        </Notice>
      ) : null}

      {model.summaryPending ? (
        <div className={cn("mt-4", dashboardPaneWidthClass)}>
          <DesktopFolderAiSummaryDashboard {...model.dashboard} />
        </div>
      ) : null}

      {tabsVisible ? (
        <div {...tabPanelProps(PANEL_ID, activeTab)}>
          {activeTab === "summary" ? (
            <div className={cn("mt-1", dashboardPaneWidthClass)}>
              <DesktopFolderAiSummaryDashboard {...model.dashboard} />
            </div>
          ) : null}
          {activeTab === "face" ? (
            <TableFrame table={tables.face}>
              <DesktopFolderFaceSummaryTable {...tables.face.props} />
            </TableFrame>
          ) : null}
          {activeTab === "speech" ? (
            <TableFrame table={tables.speech}>
              <DesktopFolderSpeechSummaryTable {...tables.speech.props} />
            </TableFrame>
          ) : null}
          {activeTab === "ai" ? (
            <TableFrame table={tables.ai}>
              {quickScanBreakdown ? (
                <TabList
                  className={cn("mb-3", dashboardPaneWidthClass)}
                  label={UI_TEXT.folderAiSummaryTabAiPipelines}
                  tabs={SUBFOLDER_DETAIL_TABS}
                  activeId={tabs.subfolderDetailTab}
                  onChange={tabs.setSubfolderDetailTab}
                  panelId={DETAIL_PANEL_ID}
                />
              ) : null}
              <div {...(quickScanBreakdown ? tabPanelProps(DETAIL_PANEL_ID, tabs.subfolderDetailTab) : {})}>
                {quickScanBreakdown && tabs.subfolderDetailTab === "quick" ? (
                  <DesktopFolderQuickScanSummaryTable
                    folderPath={model.folderPath}
                    breakdown={quickScanBreakdown}
                    hasSubfolders={model.hasSubfolders}
                  />
                ) : (
                  <DesktopFolderAiSummaryTable {...tables.ai.props} />
                )}
              </div>
            </TableFrame>
          ) : null}
          {activeTab === "geo" ? (
            <TableFrame table={tables.geo}>
              <DesktopFolderGeoSummaryTable {...tables.geo.props} />
            </TableFrame>
          ) : null}
        </div>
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
