import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";
import type { FormEvent, ReactElement, ReactNode } from "react";
import { guidedSlideButtonClass } from "./guided-slide-body";

/**
 * Shared overlay for feature slides and confirm dialogs that can open those slides.
 * The panel, header, and footer match Features overview.
 */
export function GuidedSlidePanel({
  titleId,
  primaryHeading,
  secondaryHeading,
  icon: Icon,
  iconSize,
  headerRailClass,
  bodyInsetClass,
  onClose,
  closeLabel,
  dialog = false,
  onSubmit,
  footer,
  children,
}: {
  titleId: string;
  primaryHeading: string;
  secondaryHeading: string | null;
  icon: LucideIcon;
  iconSize: number;
  headerRailClass: string;
  bodyInsetClass: string;
  onClose: () => void;
  closeLabel: string;
  /** When true, the panel is an application dialog. Feature decks stay presentational. */
  dialog?: boolean;
  /** When set, the panel itself is the form, so Enter activates the primary button. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  footer: ReactNode;
  children: ReactNode;
}): ReactElement {
  const headerAlignClass = secondaryHeading == null ? "items-center" : "items-start";
  const panelClass =
    "relative flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border-2 border-primary/70 bg-background shadow-2xl";
  const dialogProps = dialog
    ? { role: "dialog" as const, "aria-modal": true as const, "aria-labelledby": titleId }
    : {};
  const panelBody = (
    <>
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_85%_at_0%_0%,hsl(var(--primary)/0.16),transparent_58%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_85%_at_100%_100%,hsl(var(--primary)/0.14),transparent_58%)]"
        aria-hidden
      />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          <div className="relative shrink-0 border-b border-primary/25 px-6 pb-4 pt-4 md:px-10">
            <button
              type="button"
              className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-input bg-secondary p-0 text-muted-foreground shadow-none hover:text-foreground"
              aria-label={closeLabel}
              onClick={onClose}
            >
              <X size={18} aria-hidden="true" />
            </button>
            <div className={`mx-auto flex w-full max-w-5xl gap-3 pr-12 ${headerAlignClass}`}>
              <div
                className={`${headerRailClass} ${secondaryHeading == null ? "self-center pt-0" : "pt-1"}`}
              >
                <Icon size={iconSize} className="shrink-0 text-primary" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id={titleId}
                  className="m-0 line-clamp-3 break-words text-3xl font-semibold leading-snug text-foreground md:text-4xl md:leading-snug"
                >
                  {primaryHeading}
                </h3>
                {secondaryHeading ? (
                  <p className="m-0 mt-1.5 line-clamp-3 break-words text-base font-medium leading-snug text-muted-foreground md:text-lg md:leading-snug">
                    {secondaryHeading}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 md:px-10">
              <div
                className={`mx-auto flex min-h-[min(100%,72vh)] w-full max-w-5xl flex-col justify-evenly gap-10 py-10 md:gap-14 md:py-12 ${bodyInsetClass}`}
              >
                {children}
              </div>
            </div>
          </div>

          {footer}
        </div>
    </>
  );
  const panel = (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/55 p-5 backdrop-blur-sm">
      {onSubmit ? (
        <form className={panelClass} onSubmit={onSubmit} {...dialogProps}>
          {panelBody}
        </form>
      ) : (
        <div className={panelClass} {...dialogProps}>
          {panelBody}
        </div>
      )}
    </div>
  );

  return createPortal(panel, document.body);
}

export function GuidedSlideFooterFrame({
  iconRailClass,
  children,
}: {
  iconRailClass: string;
  children: ReactNode;
}): ReactElement {
  return (
    <div className="relative z-10 shrink-0 border-t border-primary/25 bg-background px-6 py-4 md:px-10">
      <div className="mx-auto flex w-full max-w-5xl gap-3 pr-12">
        <div className={iconRailClass} aria-hidden="true" />
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">{children}</div>
      </div>
    </div>
  );
}

/** Previous, page count, and Next, matching Features overview. */
export function GuidedSlideNavFooter({
  index,
  count,
  iconRailClass,
  onPrevious,
  onNext,
}: {
  index: number;
  count: number;
  iconRailClass: string;
  onPrevious: () => void;
  onNext: () => void;
}): ReactElement {
  return (
    <GuidedSlideFooterFrame iconRailClass={iconRailClass}>
      <div className="min-w-[94px]">
        {index > 0 ? (
          <button type="button" className={guidedSlideButtonClass} onClick={onPrevious}>
            <ChevronLeft size={16} aria-hidden="true" />
            Previous
          </button>
        ) : null}
      </div>
      <div className="text-sm font-semibold text-muted-foreground">
        {index + 1} / {count}
      </div>
      <div className="min-w-[72px] text-right">
        {index < count - 1 ? (
          <button type="button" className={guidedSlideButtonClass} onClick={onNext}>
            Next
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </GuidedSlideFooterFrame>
  );
}
