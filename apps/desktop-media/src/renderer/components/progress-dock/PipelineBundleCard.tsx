import { Loader2 } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { pipelineModelDownloadTitle } from "../../../shared/ai-model-download-labels";
import type { BundleView, JobView } from "../../../shared/pipeline-types";
import { cn } from "../../lib/cn";
import { bundleWorkStatus } from "../../lib/dock-card-status";
import { currentFileLineText, faceDetectionFollowUpProgress } from "../../lib/face-detection-progress-stats";
import { faceDetectionMediaBars } from "../../lib/face-detection-media-bars";
import { markDuplicateScanJobCancelRequested } from "../../lib/duplicate-files-cancelled-scan-jobs";
import { buildPipelineTimingLines, modelLoadingCopy } from "../../lib/pipeline-progress-copy";
import { pipelineStepLabel } from "../../lib/pipeline-step-label";
import { speechCurrentFileLine } from "../../lib/speech-file-progress";
import {
  buildPipelineQueueStatsText,
  bundleTerminalStatusLabel,
  currentFileNameForJob,
  failedFileCount,
  failureMessageForBundle,
} from "../../lib/pipeline-queue-progress-stats";
import { readSpeechMediaProgress } from "../../lib/pipeline-time-estimate";
import { formatCountRatio } from "../../lib/progress-stats-format";
import { queueCardPrimaryPercent } from "../../lib/running-queue-progress-percent";
import { workStatusTextClass } from "../../lib/work-status";
import { FaceDetectionProgressStats } from "./FaceDetectionProgressStats";
import { ProgressClauseText } from "./ProgressClauseText";
import { ProgressCardBody } from "./cards/ProgressCardBody";
import { ProgressDockCloseButton } from "./ProgressDockCloseButton";
import { useProgressEta, useRunningElapsed } from "./cards/use-progress-eta";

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
  const modelLoad = variant === "running" && activeJob ? modelLoadingCopy(activeJob) : null;
  const faceMediaBars =
    variant === "running" && activeJob && !followUp && !modelLoad
      ? faceDetectionMediaBars(activeJob.progress.details)
      : null;
  const speechMedia =
    activeJob?.pipelineId === "video-speech-to-text"
      ? readSpeechMediaProgress(activeJob.progress.details)
      : null;
  const jobRunning = variant === "running" && activeJob?.state === "running";
  const etaText = useProgressEta({
    running: jobRunning,
    jobId: activeJob?.jobId ?? null,
    processed: followUp ? followUp.processed : (activeJob?.progress.processed ?? 0),
    total: followUp ? followUp.total : (activeJob?.progress.total ?? 0),
    phase: followUp ? followUp.title : (activeJob?.progress.phase ?? null),
    mediaProcessedSec: speechMedia?.processedMediaSec ?? null,
    mediaTotalSec: speechMedia?.totalMediaSec ?? null,
    mediaCurrentSec: speechMedia?.currentFileDurationSec ?? null,
    mediaCurrentPercent: speechMedia?.currentFileProgressPercent ?? null,
    mediaRateStartedAtMs: speechMedia?.speechRateStartedAt ?? null,
  });
  const runningText = useRunningElapsed(jobRunning ? activeJob?.startedAt ?? null : null);
  const isDuplicateScan = bundle.jobs.some((job) => job.pipelineId === "folder-duplicate-scan");
  const completedCount = bundle.jobs.filter(
    (job) => job.state === "succeeded" || job.state === "failed" || job.state === "skipped",
  ).length;
  const total = bundle.jobs.length;
  const downloadTitle =
    variant !== "recent" && activeJob && (activeJob.state === "running" || activeJob.state === "pending")
      ? pipelineModelDownloadTitle(activeJob.pipelineId)
      : null;
  const cardName = downloadTitle ?? bundle.displayName;
  const title = variant === "running" && total > 1 ? `${completedCount + 1}/${total}: ${cardName}` : cardName;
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
        faceMediaBars
          ? faceMediaBars.imagePercent
          : progressJob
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
      status={bundleWorkStatus(bundle)}
      primaryBarLabel={modelLoad ? null : faceMediaBars?.imageLabel}
      statsText={
        modelLoad ? (
          <ModelLoadingLines title={modelLoad.title} hint={modelLoad.hint} />
        ) : faceMediaBars ? null : (
          statsTextForBundle(bundle, variant, progressJob)
        )
      }
      rightText={modelLoad ? null : rightTextForBundle(variant, activeJob, etaText, runningText)}
      showProgress={variant !== "queued"}
      secondaryBarPercent={followUp ? followUp.percent : faceMediaBars ? faceMediaBars.videoPercent : null}
      secondaryBarLabel={
        followUp
          ? `${followUp.title} ${formatCountRatio(followUp.processed, followUp.total)}`
          : faceMediaBars
            ? faceMediaBars.videoLabel
            : null
      }
      secondaryBarAriaLabel={followUp?.title ?? (faceMediaBars ? "Videos" : undefined)}
      footer={
        modelLoad ? null : (
          <>
            {variant === "running" && activeJob ? <CurrentFileLine job={activeJob} /> : null}
            {bundle.jobs.length > 1 ? <BundleBreadcrumb jobs={bundle.jobs} /> : null}
          </>
        )
      }
    />
  );
}

function CurrentFileLine({ job }: { job: JobView }): ReactElement | null {
  const fileName = currentFileNameForJob(job);
  if (!fileName) return null;
  const speechLine = speechCurrentFileLine(fileName, job.progress.details);
  const label = speechLine ?? `Processing: ${currentFileLineText(fileName, job.progress.details)}`;
  return (
    <div className="truncate text-xs" title={label} aria-label={`Current file: ${label}`}>
      {label}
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
  if (variant === "recent" && bundle.state === "succeeded") {
    // The first job can be a model download. Failed files of a later job must stay visible.
    return bundle.jobs.find((job) => failedFileCount(job) > 0) ?? activeJob;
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
          <span className={cn("font-medium", workStatusTextClass(bundleWorkStatus(bundle)))}>Cancelled</span>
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
  return <ProgressClauseText text={buildPipelineQueueStatsText(job)} />;
}

function ModelLoadingLines({ title, hint }: { title: string; hint: string | null }): ReactElement {
  return (
    <span className="grid min-w-0 grid-cols-[14px_minmax(0,1fr)] items-center gap-x-1.5 gap-y-0.5">
      <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden="true" />
      <span>{title}</span>
      {hint ? <span className="col-start-2">{hint}</span> : null}
    </span>
  );
}

function rightTextForBundle(
  variant: PipelineBundleCardProps["variant"],
  activeJob: JobView | undefined,
  etaText: string | null,
  runningText: string | null,
): ReactElement | null {
  if (variant !== "running" || !activeJob) return null;
  const lines = buildPipelineTimingLines({ runningText, timeLeftText: etaText });
  if (!lines.runningLine && !lines.timeLeftLine) return null;
  return (
    <span className="flex flex-col items-end text-right leading-snug">
      {lines.runningLine ? <span>{lines.runningLine}</span> : null}
      {lines.timeLeftLine ? <span>{lines.timeLeftLine}</span> : null}
    </span>
  );
}

function BundleBreadcrumb({ jobs }: { jobs: JobView[] }): ReactElement {
  return (
    <div className="mt-1 flex flex-wrap gap-1 text-xs">
      {jobs.map((job) => (
        <span
          key={job.jobId}
          className={cn(
            "rounded px-1.5 py-0.5",
            job.state === "running" && "bg-tint text-primary",
            job.state === "succeeded" && "bg-muted text-muted-foreground",
            job.state === "failed" && "bg-destructive/15 text-destructive",
            job.state === "cancelled" && "bg-muted text-muted-foreground line-through",
            job.state === "skipped" && "bg-muted text-muted-foreground italic",
            job.state === "pending" && "bg-muted text-muted-foreground",
          )}
        >
          {pipelineStepLabel(job.pipelineId)}
        </span>
      ))}
    </div>
  );
}

function BundleTerminalFailureStats({ bundle }: { bundle: BundleView }): ReactElement {
  const reason = failureMessageForBundle(bundle);
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className={cn("font-medium", workStatusTextClass(bundleWorkStatus(bundle)))}>
        {bundleTerminalStatusLabel(bundle.state)}
      </span>
      {reason ? <span className="text-xs">{reason}</span> : null}
    </span>
  );
}
