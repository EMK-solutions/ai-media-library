import type { ReactElement } from "react";
import type { FolderAiPipelineCounts } from "../../../shared/ipc";
import { formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import type { WorkStatus } from "../../lib/work-status";
import { SummaryMetricGrid, type SummaryMetricGridItem } from "./SummaryMetricGrid";

export function SummaryStatusLines({
  pipeline,
  completedLabel = "Analyzed",
  issueLabel,
  status,
  itemsBeforeFailed = [],
  extraItems = [],
}: {
  pipeline: FolderAiPipelineCounts;
  completedLabel?: string;
  issueLabel?: string;
  status: WorkStatus;
  /** Shown after the analyzed line and before Failed. */
  itemsBeforeFailed?: SummaryMetricGridItem[];
  extraItems?: SummaryMetricGridItem[];
}): ReactElement {
  const hasMedia = pipeline.totalImages > 0;
  const issueCount = pipeline.issueCount ?? 0;
  const done = pipeline.doneCount;
  const processed = Math.min(done + pipeline.failedCount, pipeline.totalImages);
  const remaining = Math.max(pipeline.totalImages - processed, 0);
  const workLeft = status === "notStarted" || status === "inProgress";

  const items: SummaryMetricGridItem[] = [];
  if (hasMedia && workLeft && remaining > 0) {
    items.push({ label: "To analyze", value: formatGroupedInt(remaining), valueClassName: "text-foreground" });
  }
  if (hasMedia && (!workLeft || done > 0)) {
    items.push({ label: completedLabel, value: formatGroupedInt(done) });
  }
  items.push(...itemsBeforeFailed);
  if (pipeline.failedCount > 0) {
    items.push({
      label: "Failed",
      value: formatGroupedInt(pipeline.failedCount),
      valueClassName: "text-destructive",
    });
  }
  if (issueLabel && hasMedia) {
    items.push({
      label: issueLabel,
      value: formatGroupedInt(issueCount),
      valueClassName: issueCount > 0 ? "text-warning" : undefined,
    });
  }
  items.push(...extraItems);

  return (
    <>
      {items.length > 0 ? <SummaryMetricGrid items={items} /> : null}
      {!hasMedia ? <span>{UI_TEXT.folderAiSummaryStatusEmpty}</span> : null}
    </>
  );
}
