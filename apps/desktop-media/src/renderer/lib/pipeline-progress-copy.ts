import type { JobView, PipelineId } from "../../shared/pipeline-types";
import { UI_TEXT } from "./ui-text";

export interface PipelineTimingLines {
  runningLine: string | null;
  timeLeftLine: string | null;
}

export interface ModelLoadingCopy {
  title: string;
  /** Absent for models that load quickly. */
  hint: string | null;
}

/** Running and Time left, each on its own row. */
export function buildPipelineTimingLines(input: {
  runningText: string | null;
  timeLeftText: string | null;
}): PipelineTimingLines {
  return {
    runningLine: input.runningText ? `${UI_TEXT.analysisRunningLabel}: ${input.runningText}` : null,
    timeLeftLine: input.timeLeftText ? `${UI_TEXT.analysisTimeLeftLabel}: ${input.timeLeftText}` : null,
  };
}

/**
 * Copy shown under the bar while a heavy model is loading.
 * File counts and the current file stay hidden during this stage.
 */
export function modelLoadingCopy(job: JobView): ModelLoadingCopy | null {
  if (job.state !== "running") return null;
  const model = stringDetail(job.progress.details, "loadingModel");
  if (!model) return null;
  const slow = detailFlag(job.progress.details, "loadingModelSlow");
  return {
    title: loadingTitle(job.pipelineId, model),
    hint: slow ? UI_TEXT.modelLoadingMayTakeMinute : null,
  };
}

function loadingTitle(pipelineId: PipelineId, model: string): string {
  if (pipelineId === "video-speech-to-text") return `Loading speech model ${model}`;
  if (pipelineId === "photo-analysis") return `Loading AI model ${model}`;
  if (pipelineId === "semantic-index") return `Loading vision model ${model}`;
  if (pipelineId === "face-detection") return `Loading face model ${model}`;
  return `Loading ${model}`;
}

function detailFlag(details: unknown, key: string): boolean {
  if (typeof details !== "object" || details === null) return false;
  return (details as Record<string, unknown>)[key] === true;
}

function stringDetail(details: unknown, key: string): string | null {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}
