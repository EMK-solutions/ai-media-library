import { ChevronDown, Hourglass, Loader2, Play } from "lucide-react";
import type { ReactElement } from "react";
import { UI_TEXT } from "../../lib/ui-text";
import { buttonClass } from "../ui/button-class";

export type JobActionState = "idle" | "queued" | "running";

export function jobActionState(input: { pending: boolean; queued: boolean }): JobActionState {
  if (input.pending) return "running";
  return input.queued ? "queued" : "idle";
}

function JobIcon({ state }: { state: JobActionState }): ReactElement {
  if (state === "running") return <Loader2 size={14} className="animate-spin" aria-hidden="true" />;
  if (state === "queued") return <Hourglass size={14} aria-hidden="true" />;
  return <Play size={14} aria-hidden="true" />;
}

const STATE_WORD: Record<JobActionState, string> = {
  idle: UI_TEXT.jobRun,
  queued: UI_TEXT.jobQueued,
  running: UI_TEXT.jobRunning,
};

/** Starts the job of a dashboard card. With `menuOpen` set, it opens a menu of what to run. */
export function JobActionButton({
  ariaLabel,
  title,
  state,
  disabled = false,
  menuOpen,
  onClick,
}: {
  ariaLabel: string;
  title: string;
  state: JobActionState;
  disabled?: boolean;
  menuOpen?: boolean;
  onClick: () => void;
}): ReactElement {
  const opensMenu = menuOpen !== undefined;
  return (
    <button
      type="button"
      className={buttonClass({ variant: "secondary" })}
      title={title}
      aria-label={ariaLabel}
      aria-haspopup={opensMenu ? "menu" : undefined}
      aria-expanded={menuOpen}
      disabled={disabled}
      onClick={onClick}
    >
      <JobIcon state={state} />
      {STATE_WORD[state]}
      {opensMenu ? <ChevronDown size={14} aria-hidden="true" /> : null}
    </button>
  );
}
