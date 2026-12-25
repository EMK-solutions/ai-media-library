import { useCallback, useState } from "react";
import type { PipelineOnboardingSlideId } from "../components/folder-ai-summary/PipelineOnboardingModal";
import type { SummaryPipelineKind } from "../types/folder-ai-summary-types";

export interface PipelineOnboardingState {
  open: boolean;
  slideId: PipelineOnboardingSlideId;
  /** Does nothing for a job that has no explanation. */
  openFor: (pipeline: SummaryPipelineKind | "geo" | "folderScan") => void;
  close: () => void;
}

/** The dialog that explains the jobs, opened from the info button of a card. */
export function usePipelineOnboarding(): PipelineOnboardingState {
  const [slideId, setSlideId] = useState<PipelineOnboardingSlideId>("face");
  const [open, setOpen] = useState(false);
  const openFor = useCallback((pipeline: SummaryPipelineKind | "geo" | "folderScan"): void => {
    if (pipeline === "semantic" || pipeline === "photo" || pipeline === "speech-index") return;
    setSlideId(pipeline);
    setOpen(true);
  }, []);
  return { open, slideId, openFor, close: () => setOpen(false) };
}
