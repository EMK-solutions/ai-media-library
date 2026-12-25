import { MapPin } from "lucide-react";
import type { ReactElement } from "react";
import type { FolderAiCoverageReport, FolderAiPipelineCounts, FolderGeoMediaCoverage } from "../../../shared/ipc";
import { formatCoveragePercent, formatGroupedInt } from "../../lib/folder-ai-summary-formatters";
import { UI_TEXT } from "../../lib/ui-text";
import { pipelineWorkStatus, workStatusLabel, workStatusTextClass } from "../../lib/work-status";
import type { FolderAiPipelineQueueStatus } from "../../lib/folder-ai-pipeline-queue-status";
import { ProgressBar } from "../ui/progress-bar";
import { JobActionButton } from "./JobActionButton";
import { SummaryActionCard } from "./SummaryActionCard";
import { SummaryMetricGrid } from "./SummaryMetricGrid";

function mediaCoveragePipeline(coverage: FolderGeoMediaCoverage): FolderAiPipelineCounts {
  const total = coverage.total;
  const done = coverage.locationDetailsDoneCount;
  let label: FolderAiPipelineCounts["label"] = "empty";
  if (total > 0) {
    if (done <= 0) label = "not_done";
    else if (done >= total) label = "done";
    else label = "partial";
  }
  return {
    totalImages: total,
    doneCount: done,
    failedCount: 0,
    label,
  };
}

function locationPipeline(coverage: FolderAiCoverageReport): FolderAiPipelineCounts {
  const total = coverage.geo.locationDetails.totalWithGps;
  const done = coverage.geo.locationDetails.doneCount;
  return mediaCoveragePipeline({
    total,
    locationDetailsDoneCount: done,
    withGpsCount: 0,
    withoutGpsCount: 0,
  });
}

function GeoCoverageRow({
  label,
  value,
  valueClassName,
  children,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  /** The bar of the row. */
  children: ReactElement;
}): ReactElement {
  return (
    <div className="flex flex-col gap-1.5">
      <SummaryMetricGrid items={[{ label, value, valueClassName }]} />
      {children}
    </div>
  );
}

export function SummaryGeoLocationCard({
  coverage,
  loading = false,
  actionPending = false,
  queueStatus = null,
  interactionLocked = false,
  onRunPipeline,
  onInfoClick,
}: {
  coverage: FolderAiCoverageReport;
  loading?: boolean;
  actionPending?: boolean;
  queueStatus?: FolderAiPipelineQueueStatus;
  /** Disables Play without showing this card's spinner (e.g. folder metadata scan running). */
  interactionLocked?: boolean;
  onRunPipeline?: () => void;
  onInfoClick?: () => void;
}): ReactElement {
  const imageCoverage = coverage.geo.images;
  const videoCoverage = coverage.geo.videos;
  const totalMedia = imageCoverage.total + videoCoverage.total;
  const analyzedDone = coverage.geo.locationDetails.doneCount;
  const withGps = coverage.geo.locationDetails.totalWithGps;
  const analyzedPipeline = locationPipeline(coverage);
  const status = pipelineWorkStatus(analyzedPipeline);
  const visualQueueStatus = actionPending ? "running" : queueStatus;
  const playTitle =
    visualQueueStatus === "running"
      ? "Geo-location is running"
      : visualQueueStatus === "queued"
        ? "Geo-location is waiting in queue"
        : "Run geo-location extraction";
  return (
    <SummaryActionCard
      icon={MapPin}
      title={UI_TEXT.folderAiSummaryGeoLocation}
      status={status}
      statusLabel={workStatusLabel(status, { percent: formatCoveragePercent(analyzedDone, withGps) })}
      loading={loading}
      onInfoClick={onInfoClick}
      actionSlot={
        onRunPipeline ? (
          <JobActionButton
            ariaLabel={playTitle}
            title={playTitle}
            state={visualQueueStatus ?? "idle"}
            disabled={actionPending || queueStatus !== null || interactionLocked}
            onClick={onRunPipeline}
          />
        ) : undefined
      }
    >
      {loading ? null : (
        <div className="flex flex-col gap-3">
          <GeoCoverageRow
            label="Files with GPS"
            value={withGps === 0 ? "0" : `${formatCoveragePercent(withGps, totalMedia)} (${formatGroupedInt(withGps)})`}
          >
            <ProgressBar
              percent={(withGps / Math.max(totalMedia, 1)) * 100}
              label="Files with GPS"
              status="empty"
            />
          </GeoCoverageRow>
          {withGps > 0 ? (
            <GeoCoverageRow
              label="Location extracted"
              value={`${formatCoveragePercent(analyzedDone, withGps)} (${formatGroupedInt(analyzedDone)})`}
              valueClassName={workStatusTextClass(status)}
            >
              <ProgressBar percent={(analyzedDone / withGps) * 100} label="Location extracted" status={status} />
            </GeoCoverageRow>
          ) : null}
        </div>
      )}
    </SummaryActionCard>
  );
}
