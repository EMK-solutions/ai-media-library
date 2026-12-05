import { useEffect, useMemo, useState, type ReactElement } from "react";
import type { GuidedSlideConfig } from "./guided-slide-types";
import { GUIDED_SLIDE_ICON_RAIL_CLASS, GuidedSlideBody } from "./guided-slide-body";
import { GuidedSlideNavFooter, GuidedSlidePanel } from "./guided-slide-panel";

export function GuidedSlideModal({
  open,
  onClose,
  flowTitle,
  slides,
  initialSlideIndex = 0,
  /**
   * When true: slide 0 keeps `flowTitle` as the large heading and `slideHeadline` as the smaller line;
   * slides 1+ swap so `slideHeadline` is large and `flowTitle` is the smaller line (product welcome).
   */
  slideHeadlineAsPrimaryExceptFirst = false,
  /**
   * When true with `slideHeadlineAsPrimaryExceptFirst`: on slide 0 only, the large heading is
   * `slideHeadline` and there is no subtitle (e.g. People module help). Welcome / other decks omit this.
   */
  firstSlideUseSlideHeadlineAsSolePrimary = false,
  onSlideAction,
}: {
  open: boolean;
  onClose: () => void;
  flowTitle: string;
  slides: readonly GuidedSlideConfig[];
  initialSlideIndex?: number;
  slideHeadlineAsPrimaryExceptFirst?: boolean;
  firstSlideUseSlideHeadlineAsSolePrimary?: boolean;
  /** In-slide buttons (e.g. open reference sheet); parent interprets `actionId`. */
  onSlideAction?: (actionId: string) => void;
}): ReactElement | null {
  const safeInitial = useMemo(() => {
    if (slides.length === 0) return 0;
    return Math.min(Math.max(0, initialSlideIndex), slides.length - 1);
  }, [initialSlideIndex, slides.length]);

  const [index, setIndex] = useState(safeInitial);

  useEffect(() => {
    if (open) setIndex(safeInitial);
  }, [open, safeInitial]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(0, current - 1));
      if (event.key === "ArrowRight") setIndex((current) => Math.min(slides.length - 1, current + 1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, slides.length]);

  if (!open || slides.length === 0) return null;

  const slide = slides[index] ?? slides[0];
  const headings = slideHeadings(slide, index, flowTitle, {
    slideHeadlineAsPrimaryExceptFirst,
    firstSlideUseSlideHeadlineAsSolePrimary,
  });
  const highlightsLayout = slide.featureHighlightsLayout ?? "grid";
  const headerRailClass =
    highlightsLayout === "flow-row" ? "flex w-10 shrink-0 justify-center md:w-12" : GUIDED_SLIDE_ICON_RAIL_CLASS;
  const isFlowRowVisualOnly =
    highlightsLayout === "flow-row" &&
    (slide.featureHighlights?.length ?? 0) > 0 &&
    slide.blocks.length === 0;
  const bodyInsetClass = isFlowRowVisualOnly ? "" : index > 0 ? "pr-12" : "";

  return (
    <GuidedSlidePanel
      titleId={`guided-slide-title-${slide.id}`}
      primaryHeading={headings.primary}
      secondaryHeading={headings.secondary}
      icon={slide.icon}
      iconSize={highlightsLayout === "flow-row" ? 56 : 76}
      headerRailClass={headerRailClass}
      bodyInsetClass={bodyInsetClass}
      onClose={onClose}
      closeLabel="Close guide"
      footer={
        <GuidedSlideNavFooter
          index={index}
          count={slides.length}
          iconRailClass={GUIDED_SLIDE_ICON_RAIL_CLASS}
          onPrevious={() => setIndex((current) => Math.max(0, current - 1))}
          onNext={() => setIndex((current) => Math.min(slides.length - 1, current + 1))}
        />
      }
    >
      <GuidedSlideBody slide={slide} iconRailClass={GUIDED_SLIDE_ICON_RAIL_CLASS} onSlideAction={onSlideAction} />
    </GuidedSlidePanel>
  );
}

function slideHeadings(
  slide: GuidedSlideConfig,
  index: number,
  flowTitle: string,
  options: {
    slideHeadlineAsPrimaryExceptFirst: boolean;
    firstSlideUseSlideHeadlineAsSolePrimary: boolean;
  },
): { primary: string; secondary: string | null } {
  const slideHeadlineTrimmed = slide.slideHeadline.trim();
  const solePrimaryFirst =
    options.slideHeadlineAsPrimaryExceptFirst &&
    options.firstSlideUseSlideHeadlineAsSolePrimary &&
    index === 0 &&
    slideHeadlineTrimmed.length > 0;
  const useSlideHeadlinePrimary =
    options.slideHeadlineAsPrimaryExceptFirst && index > 0 && !solePrimaryFirst;
  if (solePrimaryFirst) {
    return { primary: slide.slideHeadline, secondary: null };
  }
  if (useSlideHeadlinePrimary) {
    return {
      primary: slideHeadlineTrimmed.length > 0 ? slide.slideHeadline : flowTitle,
      secondary: slideHeadlineTrimmed.length > 0 && slide.hideFlowSubtitle !== true ? flowTitle : null,
    };
  }
  return {
    primary: flowTitle,
    secondary: slideHeadlineTrimmed.length > 0 ? slide.slideHeadline : null,
  };
}
