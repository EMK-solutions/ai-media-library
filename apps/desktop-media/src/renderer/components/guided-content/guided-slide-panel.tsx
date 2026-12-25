import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, type FormEvent, type ReactElement, type ReactNode } from "react";
import { useDialogFocus } from "../../hooks/use-dialog-focus";
import { buttonClass } from "../ui/button-class";
import { guidedSlideButtonClass, guidedSlidePrimaryButtonClass } from "./guided-slide-body";

/**
 * Shared modal frame for feature slides and for confirm dialogs that can open those slides.
 * The height is fixed, so the buttons stay in place from slide to slide.
 * Escape closes it, and the left and right arrow keys change the slide.
 */
export function GuidedSlidePanel({
  primaryHeading,
  secondaryHeading,
  icon: Icon,
  iconSize,
  headerRailClass,
  onClose,
  closeLabel,
  onPrevious,
  onNext,
  onSubmit,
  footer,
  children,
}: {
  primaryHeading: string;
  secondaryHeading: string | null;
  icon: LucideIcon;
  iconSize: number;
  headerRailClass: string;
  onClose: () => void;
  closeLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  /** When set, the content is a form, so Enter activates the primary button. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  footer: ReactNode;
  children: ReactNode;
}): ReactElement {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useDialogFocus(true, (event) => {
    if (event.key === "Escape") onClose();
    if (event.key === "ArrowLeft") onPrevious();
    if (event.key === "ArrowRight") onNext();
  });

  // The button that changed the slide can be gone, and the focus with it.
  useEffect(() => {
    const active = document.activeElement;
    if (active === null || active === document.body) headingRef.current?.focus();
  }, [primaryHeading]);

  const content = (
    <>
      <div className="flex shrink-0 items-center gap-4 border-b border-border px-6 py-3">
        <div className={headerRailClass}>
          <Icon size={iconSize} className="shrink-0 text-primary" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h3
            ref={headingRef}
            id={titleId}
            tabIndex={-1}
            className="m-0 line-clamp-3 break-words text-xl font-semibold text-foreground outline-none"
          >
            {primaryHeading}
          </h3>
          {secondaryHeading ? (
            <p className="mt-1 line-clamp-3 break-words text-sm text-muted-foreground">{secondaryHeading}</p>
          ) : null}
        </div>
        <button
          type="button"
          className={buttonClass({ variant: "ghost", size: "icon", className: "self-start" })}
          title={closeLabel}
          aria-label={closeLabel}
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6">
        <div className="flex min-h-full flex-col justify-evenly gap-8 py-8">{children}</div>
      </div>
      {footer}
    </>
  );
  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-overlay p-5">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex h-[min(88vh,680px)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-border bg-card shadow-2xl outline-none"
      >
        {onSubmit ? (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={onSubmit}>
            {content}
          </form>
        ) : (
          content
        )}
      </div>
    </div>,
    document.body,
  );
}

export function GuidedSlideFooterFrame({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-6 py-3">{children}</div>
  );
}

/** Previous, page count, and Next, matching Features overview. */
export function GuidedSlideNavFooter({
  index,
  count,
  onPrevious,
  onNext,
}: {
  index: number;
  count: number;
  onPrevious: () => void;
  onNext: () => void;
}): ReactElement {
  return (
    <GuidedSlideFooterFrame>
      <div className="w-28">
        {index > 0 ? (
          <button type="button" className={guidedSlideButtonClass} onClick={onPrevious}>
            <ChevronLeft size={16} aria-hidden="true" />
            Previous
          </button>
        ) : null}
      </div>
      <div className="text-sm text-muted-foreground">
        {index + 1} / {count}
      </div>
      <div className="w-28 text-right">
        {index < count - 1 ? (
          <button type="button" className={guidedSlidePrimaryButtonClass} onClick={onNext}>
            Next
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </GuidedSlideFooterFrame>
  );
}
