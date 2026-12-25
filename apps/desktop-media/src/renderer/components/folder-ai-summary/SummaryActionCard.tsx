import { Eye, Info } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { cn } from "../../lib/cn";
import type { WorkStatus } from "../../lib/work-status";
import { buttonClass } from "../ui/button-class";
import { ProgressBar } from "../ui/progress-bar";
import { PendingSpinner } from "./SummaryStatusPrimitives";
import { WorkStatusWord } from "./WorkStatusWord";

export function SummaryActionCard({
  icon: Icon,
  title,
  status,
  statusLabel,
  failedCount,
  loading = false,
  progressPercent,
  children,
  actionSlot,
  headerSlot,
  headerMode,
  titleAction,
  onInfoClick,
  onViewClick,
  viewTitle,
  wide = false,
}: {
  icon: LucideIcon;
  title: string;
  status: WorkStatus;
  statusLabel: string;
  /** Files that failed. Shown in red beside the status word. */
  failedCount?: number;
  loading?: boolean;
  /** Adds a bar. It stays hidden while there is nothing to show progress for. */
  progressPercent?: number;
  children?: ReactNode;
  /** Job button. Its menu opens under the action row. */
  actionSlot?: ReactNode;
  /** Settings menu, used when `headerMode` is `settings`. */
  headerSlot?: ReactNode;
  /** What sits beside the job button. Without it, a given `headerSlot` replaces the info button. */
  headerMode?: "info" | "settings";
  /** Button beside the title. */
  titleAction?: ReactNode;
  onInfoClick?: () => void;
  onViewClick?: () => void;
  viewTitle?: string;
  /** Takes a whole row, for a card with two columns. */
  wide?: boolean;
}): ReactElement {
  const showSettings = headerMode === "settings" || (headerMode == null && headerSlot != null);
  const settings = showSettings ? headerSlot : null;
  const showInfo = !showSettings && onInfoClick != null;
  const hasActions = Boolean(actionSlot || settings || showInfo || onViewClick);
  const showProgress = !loading && progressPercent !== undefined && status !== "empty" && status !== "notStarted";
  const viewLabel = viewTitle ?? `View ${title} results`;

  return (
    <section
      data-status={loading ? "loading" : status}
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5",
        wide && "col-span-full max-w-3xl",
      )}
    >
      <div className="flex min-h-8 items-center gap-2">
        <Icon size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <h3 className="m-0 min-w-0 text-sm font-semibold text-foreground">{title}</h3>
        {titleAction}
        {loading ? (
          <PendingSpinner className="ml-auto size-4 shrink-0" />
        ) : (
          <WorkStatusWord status={status} label={statusLabel} failedCount={failedCount} />
        )}
      </div>
      {children ? <div className="text-sm text-muted-foreground">{children}</div> : null}
      {showProgress ? <ProgressBar percent={progressPercent} label={`${title} progress`} status={status} /> : null}
      {hasActions ? (
        <div className="relative mt-auto flex items-center gap-1.5">
          {actionSlot}
          {settings}
          {showInfo ? (
            <button
              type="button"
              className={buttonClass({ variant: "ghost", size: "icon" })}
              title={`About ${title}`}
              aria-label={`About ${title}`}
              onClick={onInfoClick}
            >
              <Info size={16} aria-hidden="true" />
            </button>
          ) : null}
          {onViewClick ? (
            <button
              type="button"
              className={buttonClass({ variant: "ghost", size: "icon", className: "ml-auto" })}
              title={viewLabel}
              aria-label={viewLabel}
              onClick={onViewClick}
            >
              <Eye size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
