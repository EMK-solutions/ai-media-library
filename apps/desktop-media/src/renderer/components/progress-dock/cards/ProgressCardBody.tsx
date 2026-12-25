import type { ReactElement, ReactNode } from "react";
import type { WorkStatus } from "../../../lib/work-status";
import { Notice } from "../../ui/notice";
import { ProgressBar } from "../../ui/progress-bar";
import { ProgressClauseText } from "../ProgressClauseText";

interface ProgressCardBodyProps {
  title: ReactNode;
  action?: ReactNode;
  progressPercent: number;
  ariaLabel: string;
  statsText: ReactNode;
  rightText?: ReactNode;
  error?: string | null;
  /** Color of the bars: blue while running, green when done, amber when stopped early, red when failed. */
  status?: WorkStatus;
  showProgress?: boolean;
  secondaryBarPercent?: number | null;
  secondaryBarLabel?: ReactNode;
  secondaryBarAriaLabel?: string;
  /** Shown above the primary bar, used when a second bar needs the first one labeled. */
  primaryBarLabel?: ReactNode;
  footer?: ReactNode;
}

export function ProgressCardBody({
  title,
  action,
  progressPercent,
  ariaLabel,
  statsText,
  rightText,
  error,
  showProgress = true,
  secondaryBarPercent,
  secondaryBarLabel,
  secondaryBarAriaLabel,
  status = "inProgress",
  primaryBarLabel,
  footer,
}: ProgressCardBodyProps): ReactElement {
  return (
    <section className="m-0 rounded-lg border border-border bg-card px-3 py-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold">{title}</h2>
        {action ? <div className="flex items-center gap-2">{action}</div> : null}
      </div>
      {error ? (
        <Notice tone="failed" className="mt-2">
          {error}
        </Notice>
      ) : null}
      {showProgress ? (
        <div className="mt-1.5 flex flex-col gap-1.5">
          {primaryBarLabel ? <BarLabel text={primaryBarLabel} /> : null}
          <ProgressBar percent={progressPercent} label={ariaLabel} status={status} />
          {secondaryBarPercent != null ? (
            <>
              {secondaryBarLabel ? <BarLabel text={secondaryBarLabel} /> : null}
              <ProgressBar
                percent={secondaryBarPercent}
                label={secondaryBarAriaLabel ?? "Secondary progress"}
                status={status}
              />
            </>
          ) : null}
          <div className="text-sm text-muted-foreground">
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <ProgressClauseText text={statsText} />
              </span>
              {rightText ? <span className="shrink-0">{rightText}</span> : null}
            </div>
            {footer}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function BarLabel({ text }: { text: ReactNode }): ReactElement {
  return (
    <div className="text-xs text-muted-foreground">
      <ProgressClauseText text={text} />
    </div>
  );
}
