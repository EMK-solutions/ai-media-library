import { Loader2 } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import type { BundleView, JobView } from "../../../shared/pipeline-types";
import { cn } from "../../lib/cn";
import { currentFileLineText, faceDetectionFollowUpProgress } from "../../lib/face-detection-progress-stats";
import { markDuplicateScanJobCancelRequested } from "../../lib/duplicate-files-cancelled-scan-jobs";
import {
  buildPipelineQueueRightText,
  buildPipelineQueueStatsText,
  bundleTerminalStatusLabel,
  currentFileNameForJob,
  failureMessageForBundle,
} from "../../lib/pipeline-queue-progress-stats";
import { formatCountRatio } from "../../lib/progress-stats-format";
import { queueCardPrimaryPercent } from "../../lib/running-queue-progress-percent";
import { UI_TEXT } from "../../lib/ui-text";
import { FaceDetectionProgressStats } from "./FaceDetectionProgressStats";
import { ProgressCardBody } from "./cards/ProgressCardBody";
import { ProgressDockCloseButton } from "./ProgressDockCloseButton";
import { useProgressEta } from "./cards/use-progress-eta";

interface PipelineBundleCardProps {
  bundle: BundleView;
  variant: "running" | "queued" | "recent";
  onDismissRecent: (bundleId: string) => void;
}

export function PipelineBundleCard({ bundle, variant, onDismissRecent }: PipelineBundleCardProps): ReactElement {
  const activeJob = bundle.jobs.find((job) => job.state === "running") ?? bundle.jobs[0];
  const progressJob = progressJobForBundle(bundle, variant, activeJob);
  const followUp =
    variant === "running" && activeJob ? faceDetectionFollowUpProgress(activeJob.progress.details) : null;
  const etaText = useProgressEta({
    running: variant === "running" && activeJob?.state === "running",
    jobId: activeJob?.jobId ?? null,
    processed: followUp ? followUp.processed : (activeJob?.progress.processed ?? 0),
    total: followUp ? followUp.total : (activeJob?.progress.total ?? 0),
    phase: followUp ? followUp.title : (activeJob?.progress.phase ?? null),
  });
  const isDuplicateScan = bundle.jobs.some((job) => job.pipelineId === "folder-duplicate-scan");
  const completedCount = bundle.jobs.filter(
    (job) => job.state === "succeeded" || job.state === "failed" || job.state === "skipped",
  ).length;
  const total = bundle.jobs.length;
  const title = variant === "running" && total > 1 ? `${completedCount + 1}/${total}: ${bundle.displayName}` : bundle.displayName;
  const action =
    variant === "running" ? (
      <ProgressDockCloseButton
        title={`Cancel ${bundle.displayName}`}
        ariaLabel={`Cancel ${bundle.displayName}`}
        onClick={() => {
          if (isDuplicateScan) {
            markDuplicateScanJobCancelRequested(activeJob?.jobId);
          }
          void window.desktopApi.pipelines.cancelBundle(bundle.bundleId);
        }}
      />
    ) : variant === "recent" ? (
      <ProgressDockCloseButton
        title={`Dismiss ${bundle.displayName}`}
        ariaLabel={`Dismiss ${bundle.displayName}`}
        onClick={() => onDismissRecent(bundle.bundleId)}
      />
    ) : undefined;

  return (
    <ProgressCardBody
      title={title}
      action={action}
      progressPercent={
        progressJob
          ? queueCardPrimaryPercent({
              variant,
              bundleState: bundle.state,
              jobState: progressJob.state,
              processed: progressJob.progress.processed,
              total: progressJob.progress.total,
            })
          : 0
      }
      ariaLabel={`${bundle.displayName} progress`}
      statsText={statsTextForBundle(bundle, variant, progressJob)}
      rightText={rightTextForBundle(variant, activeJob, etaText)}
      showProgress={variant !== "queued"}
      secondaryBarPercent={followUp ? followUp.percent : null}
      secondaryBarLabel={
        followUp ? `${followUp.title} ${formatCountRatio(followUp.processed, followUp.total)}` : null
      }
      secondaryBarAriaLabel={followUp?.title}
      footer={
        <>
          {variant === "running" && activeJob ? <CurrentFileLine job={activeJob} /> : null}
          {bundle.jobs.length > 1 ? <BundleBreadcrumb jobs={bundle.jobs} /> : null}
        </>
      }
    />
  );
}

function CurrentFileLine({ job }: { job: JobView }): ReactElement | null {
  const fileName = currentFileNameForJob(job);
  if (!fileName) return null;
  const label = currentFileLineText(fileName, job.progress.details);
  return (
    <div className="truncate text-xs" title={label} aria-label={`Current file: ${label}`}>
      {`Processing: ${label}`}
    </div>
  );
}

function progressJobForBundle(
  bundle: BundleView,
  variant: PipelineBundleCardProps["variant"],
  activeJob: JobView | undefined,
): JobView | undefined {
  if (variant === "recent" && bundle.state === "cancelled") {
    return [...bundle.jobs]
      .filter((job) => job.state === "cancelled")
      .sort((a, b) => b.progress.processed - a.progress.processed)[0] ?? activeJob;
  }
  return activeJob;
}

function statsTextForBundle(
  bundle: BundleView,
  variant: PipelineBundleCardProps["variant"],
  activeJob: JobView | undefined,
): ReactNode {
  if (variant === "recent") {
    if (bundle.state === "cancelled" && activeJob) {
      return (
        <>
          <span className="font-medium text-amber-500">Cancelled</span>
          <span>{` · `}</span>
          <JobStats job={activeJob} />
        </>
      );
    }
    if (bundle.state === "succeeded" && activeJob) {
      return <JobStats job={activeJob} />;
    }
    if (bundle.state === "failed" || bundle.state === "partial") {
      return <BundleTerminalFailureStats bundle={bundle} />;
    }
    return bundleTerminalStatusLabel(bundle.state);
  }
  if (variant === "queued" || !activeJob) {
    return `${bundle.jobs.length} step${bundle.jobs.length === 1 ? "" : "s"}`;
  }
  return <JobStats job={activeJob} />;
}

function JobStats({ job }: { job: JobView }): ReactElement | string {
  if (job.pipelineId === "face-detection") {
    return <FaceDetectionProgressStats job={job} />;
  }
  return buildPipelineQueueStatsText(job);
}

function rightTextForBundle(
  variant: PipelineBundleCardProps["variant"],
  activeJob: JobView | undefined,
  etaText: string | null,
): ReactElement | null {
  if (variant !== "running" || !activeJob) return null;
  const warmup = buildPipelineQueueRightText(activeJob);
  if (warmup) return <WarmupHint text={warmup} />;
  if (!etaText) return null;
  return <span>{`${UI_TEXT.analysisTimeLeftLabel}: ${etaText}`}</span>;
}

function WarmupHint({ text }: { text: string }): ReactElement {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}

function BundleBreadcrumb({ jobs }: { jobs: JobView[] }): ReactElement {
  return (
    <div className="flex flex-wrap gap-1 text-[10px]">
      {jobs.map((job) => (
        <span
          key={job.jobId}
          className={cn(
            "rounded px-1 py-0.5",
            job.state === "running" && "bg-muted/30 text-foreground",
            job.state === "succeeded" && "bg-muted/30 text-muted-foreground",
            job.state === "failed" && "bg-red-500/20 text-red-200",
            job.state === "cancelled" && "bg-muted/40 text-muted-foreground line-through",
            job.state === "skipped" && "bg-muted/40 text-muted-foreground italic",
            job.state === "pending" && "bg-muted/30 text-muted-foreground",
          )}
        >
          {job.pipelineId}
        </span>
      ))}
    </div>
  );
}

function BundleTerminalFailureStats({ bundle }: { bundle: BundleView }): ReactElement {
  const reason = failureMessageForBundle(bundle);
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="font-medium text-amber-500">{bundleTerminalStatusLabel(bundle.state)}</span>
      {reason ? <span className="text-xs leading-snug text-muted-foreground">{reason}</span> : null}
    </span>
  );
}
