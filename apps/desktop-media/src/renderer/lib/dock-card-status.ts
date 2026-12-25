import type { BundleState } from "../../shared/pipeline-types";
import type { WorkStatus } from "./work-status";

/** Color of a card in the progress dock. A job that stopped early needs attention, because work is left. */
export function dockCardStatus(card: {
  running: boolean;
  error: string | null | undefined;
  stoppedEarly: boolean;
}): WorkStatus {
  if (card.running) return "inProgress";
  if (card.error) return "failed";
  return card.stoppedEarly ? "attention" : "done";
}

const BUNDLE_STATUS: Record<BundleState, WorkStatus> = {
  queued: "notStarted",
  running: "inProgress",
  succeeded: "done",
  failed: "failed",
  cancelled: "attention",
  partial: "attention",
};

export function bundleWorkStatus(state: BundleState): WorkStatus {
  return BUNDLE_STATUS[state];
}
