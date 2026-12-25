import { Eye, Info } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { toneBorder, toneText } from "./summary-card-formatters";
import type { SummaryStatusTone } from "./summary-card-types";

export const summaryCardActionButtonClass =
  "inline-flex h-10 w-10 shrink-0 appearance-none items-center justify-center border-0 bg-transparent p-0 text-muted-foreground/80 shadow-none outline-hidden ring-0 transition-all duration-150 ease-out hover:scale-125 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50";

export function SummaryActionCard({
  icon: Icon,
  title,
  tone,
  statusSlot,
  children,
  actionSlot,
  headerSlot,
  headerMode,
  titleAction,
  onInfoClick,
  onViewClick,
  viewTitle,
  titleClassName,
  iconClassName,
  contentAlign = "center",
}: {
  icon: LucideIcon;
  title: string;
  tone: SummaryStatusTone;
  statusSlot: ReactNode;
  children: ReactNode;
  actionSlot?: ReactNode;
  /**
   * `info` shows the about button. `settings` shows `headerSlot` in that same one-icon slot.
   * Omit to keep the previous behavior: a provided `headerSlot` replaces the info button.
   */
  headerMode?: "info" | "settings";
  /** Settings menu, used when `headerMode` is `settings`. */
  headerSlot?: ReactNode;
  /** Sits at the end of the title row, left of the narrow action column. */
  titleAction?: ReactNode;
  onInfoClick?: () => void;
  onViewClick?: () => void;
  viewTitle?: string;
  titleClassName?: string;
  iconClassName?: string;
  /** Top-aligns the status and detail row. Other cards keep them vertically centered. */
  contentAlign?: "center" | "start";
}): ReactElement {
  const showSettings = headerMode === "settings" || (headerMode == null && headerSlot != null);
  const hasActions = Boolean(showSettings || onInfoClick || onViewClick || actionSlot);

  return (
    <section className={cn("min-w-[560px] flex-1 rounded-xl border bg-primary/5 p-4 shadow-xs", toneBorder(tone))}>
      <div
        className={cn(
          "grid grid-rows-[auto_auto] gap-x-4 gap-y-3",
          hasActions ? "grid-cols-[86px_minmax(0,1fr)_36px]" : "grid-cols-[86px_minmax(0,1fr)]",
        )}
      >
        <div className="flex items-center justify-center">
          <Icon size={56} className={cn(toneText(tone), iconClassName)} aria-hidden="true" />
        </div>
        <div className="flex min-h-14 min-w-0 items-start gap-1">
          <h3 className={cn("m-0 flex min-h-14 min-w-0 flex-1 items-center font-semibold leading-tight text-foreground", titleClassName)}>
            {title}
          </h3>
          {titleAction}
        </div>
        {hasActions ? (
          <div className="row-span-2 flex flex-col items-end justify-between gap-2">
            {showSettings ? (
              headerSlot
            ) : onInfoClick ? (
                <button
                  type="button"
                  className={summaryCardActionButtonClass}
                  title={`About ${title}`}
                  aria-label={`About ${title}`}
                  onClick={onInfoClick}
                >
                  <Info size={25} aria-hidden="true" />
                </button>
              ) : (
                <span aria-hidden="true" className="h-10 w-10" />
              )}
            {onViewClick ? (
              <button
                type="button"
                className={summaryCardActionButtonClass}
                title={viewTitle ?? `View ${title} results`}
                aria-label={viewTitle ?? `View ${title} results`}
                onClick={onViewClick}
              >
                <Eye size={25} aria-hidden="true" />
              </button>
            ) : (
              <span aria-hidden="true" className="h-10 w-10" />
            )}
            {actionSlot ?? <span aria-hidden="true" className="h-10 w-10" />}
          </div>
        ) : null}
        <div
          className={cn(
            "flex flex-col items-center gap-1",
            contentAlign === "start" ? "justify-start" : "justify-center",
          )}
        >
          {statusSlot}
        </div>
        <div
          className={cn(
            "flex min-h-10 gap-3 pl-2",
            contentAlign === "start" ? "items-start" : "items-center",
          )}
        >
          {children}
        </div>
      </div>
    </section>
  );
}
