import { ChevronRight } from "lucide-react";
import { useEffect, useId, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { GuidedSlideConfig } from "./guided-slide-types";
import {
  GUIDED_SLIDE_ICON_RAIL_CLASS,
  GuidedSlideBody,
  guidedSlideButtonClass,
  guidedSlidePrimaryButtonClass,
} from "./guided-slide-body";
import { GuidedSlideFooterFrame, GuidedSlideNavFooter, GuidedSlidePanel } from "./guided-slide-panel";

/** One footer button. `opensInfo` advances into the attached feature slides. */
export interface AppSlideDialogAction {
  label: string;
  onClick?: () => void;
  /** Filled button. Enter activates the first primary action on the prompt slide. */
  variant?: "primary" | "secondary";
  /** Show the first feature slide instead of calling `onClick`. */
  opensInfo?: boolean;
}

/**
 * Confirm or info dialog in the Features overview frame.
 * Pass one action for an info notice, confirm plus cancel for a choice, and
 * an `opensInfo` action when More info should continue into catalog slides.
 * Previous on the first info slide returns to the prompt.
 */
export function AppSlideDialog({
  open = true,
  title,
  icon,
  subtitle = null,
  children,
  actions,
  infoSlides = [],
  onClose,
  closeLabel = "Close",
}: {
  open?: boolean;
  title: string;
  icon: LucideIcon;
  subtitle?: string | null;
  children?: ReactNode;
  actions: readonly AppSlideDialogAction[];
  infoSlides?: readonly GuidedSlideConfig[];
  onClose: () => void;
  closeLabel?: string;
}): ReactElement | null {
  const titleId = useId();
  const [index, setIndex] = useState(0);
  const slideCount = 1 + infoSlides.length;
  const infoSlide = index > 0 ? infoSlides[index - 1] : undefined;

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(0, current - 1));
      if (event.key === "ArrowRight") setIndex((current) => Math.min(slideCount - 1, current + 1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, slideCount]);

  if (!open) return null;

  const submitPrimary = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (index !== 0) return;
    const primary = actions.find((action) => action.variant === "primary" && action.opensInfo !== true);
    primary?.onClick?.();
  };

  return (
    <GuidedSlidePanel
        titleId={titleId}
        primaryHeading={infoSlide ? infoSlide.slideHeadline || title : title}
        secondaryHeading={infoSlide ? null : subtitle}
        icon={infoSlide?.icon ?? icon}
        iconSize={76}
        headerRailClass={GUIDED_SLIDE_ICON_RAIL_CLASS}
        bodyInsetClass={index > 0 ? "pr-12" : ""}
        onClose={onClose}
        closeLabel={closeLabel}
        dialog
        onSubmit={submitPrimary}
        footer={
          index > 0 ? (
            <GuidedSlideNavFooter
              index={index}
              count={slideCount}
              iconRailClass={GUIDED_SLIDE_ICON_RAIL_CLASS}
              onPrevious={() => setIndex((current) => Math.max(0, current - 1))}
              onNext={() => setIndex((current) => Math.min(slideCount - 1, current + 1))}
            />
          ) : (
            <PromptFooter actions={actions} infoCount={infoSlides.length} onOpenInfo={() => setIndex(1)} />
          )
        }
      >
        {infoSlide ? (
          <GuidedSlideBody slide={infoSlide} iconRailClass={GUIDED_SLIDE_ICON_RAIL_CLASS} />
        ) : (
          <div className="flex w-full gap-3">
            <div className={GUIDED_SLIDE_ICON_RAIL_CLASS} aria-hidden="true" />
            <div className="flex min-w-0 flex-1 flex-col gap-10 md:gap-14">{children}</div>
          </div>
        )}
      </GuidedSlidePanel>
  );
}

function PromptFooter({
  actions,
  infoCount,
  onOpenInfo,
}: {
  actions: readonly AppSlideDialogAction[];
  infoCount: number;
  onOpenInfo: () => void;
}): ReactElement {
  return (
    <GuidedSlideFooterFrame iconRailClass={GUIDED_SLIDE_ICON_RAIL_CLASS}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {actions.map((action) => (
          <PromptActionButton key={action.label} action={action} infoCount={infoCount} onOpenInfo={onOpenInfo} />
        ))}
      </div>
      <div className="text-sm font-semibold text-muted-foreground">
        {infoCount > 0 ? `1 / ${infoCount + 1}` : null}
      </div>
      <div className="min-w-[72px]" />
    </GuidedSlideFooterFrame>
  );
}

function PromptActionButton({
  action,
  infoCount,
  onOpenInfo,
}: {
  action: AppSlideDialogAction;
  infoCount: number;
  onOpenInfo: () => void;
}): ReactElement | null {
  if (action.opensInfo && infoCount === 0) return null;
  const className = action.variant === "primary" ? guidedSlidePrimaryButtonClass : guidedSlideButtonClass;
  if (action.opensInfo) {
    return (
      <button type="button" className={className} onClick={onOpenInfo}>
        {action.label}
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    );
  }
  if (action.variant === "primary") {
    return (
      <button type="submit" className={className} autoFocus>
        {action.label}
      </button>
    );
  }
  return (
    <button type="button" className={className} onClick={action.onClick}>
      {action.label}
    </button>
  );
}
