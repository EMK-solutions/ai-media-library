import { Fragment, type ReactElement } from "react";
import { GuidedContentBlockView } from "./guided-content-block";
import type { GuidedSlideConfig } from "./guided-slide-types";

/** Icon column width shared by the slide header, body, and footer. */
export const GUIDED_SLIDE_ICON_RAIL_CLASS = "flex w-[76px] shrink-0 justify-center";

export const guidedSlideButtonClass =
  "m-0 inline-flex h-9 items-center gap-2 rounded-md border border-input bg-secondary px-3 text-sm text-foreground shadow-none";

export const guidedSlidePrimaryButtonClass =
  "m-0 inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground shadow-none";

/** Highlights and text blocks for one catalog slide. */
export function GuidedSlideBody({
  slide,
  iconRailClass,
  onSlideAction,
}: {
  slide: GuidedSlideConfig;
  iconRailClass: string;
  onSlideAction?: (actionId: string) => void;
}): ReactElement {
  const highlights = slide.featureHighlights ?? [];
  const highlightsLayout = slide.featureHighlightsLayout ?? "grid";

  return (
    <>
      {highlights.length > 0 && highlightsLayout === "flow-row" ? (
        <div className="flex w-full min-w-0 flex-col items-center gap-2">
          <div className="flex w-full min-w-0 max-w-5xl items-center justify-stretch">
            {highlights.map((row, hi) => {
              const RowIcon = row.icon;
              return (
                <Fragment key={`${row.label}-icon-${hi}`}>
                  {hi > 0 ? (
                    <span
                      className="flex h-14 w-3 shrink-0 items-center justify-center md:h-[4.25rem] md:w-3.5"
                      aria-hidden
                    >
                      <span className="origin-center scale-y-[2.05] text-3xl font-semibold leading-none text-primary/80 md:scale-y-[1.95] md:text-4xl">
                        &gt;
                      </span>
                    </span>
                  ) : null}
                  <div className="flex min-w-0 flex-1 justify-center">
                    <RowIcon className="size-14 shrink-0 text-primary md:size-[4.25rem]" aria-hidden />
                  </div>
                </Fragment>
              );
            })}
          </div>
          <div className="flex w-full min-w-0 max-w-5xl items-start justify-stretch">
            {highlights.map((row, hi) => (
              <Fragment key={`${row.label}-label-${hi}`}>
                {hi > 0 ? <span className="w-3 shrink-0 md:w-3.5" aria-hidden /> : null}
                <div className="flex min-w-0 flex-1 flex-col items-center text-center">
                  <span className="text-base font-semibold leading-snug text-foreground md:text-xl md:leading-snug">
                    {row.label}
                  </span>
                </div>
              </Fragment>
            ))}
          </div>
        </div>
      ) : null}
      {highlights.length > 0 && highlightsLayout !== "flow-row" ? (
        <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-4">
          {highlights.map((row, hi) => {
            const RowIcon = row.icon;
            return (
              <div
                key={`${row.label}-${hi}`}
                className="flex flex-col items-center gap-2 rounded-lg border border-border/80 bg-muted/35 px-3 py-5 text-center md:gap-2.5 md:py-7"
              >
                <RowIcon className="size-10 shrink-0 text-primary md:size-12" aria-hidden />
                <span className="text-base font-semibold leading-snug text-foreground md:text-lg">{row.label}</span>
                {row.caption != null && row.caption.trim().length > 0 ? (
                  <span className="text-xs leading-snug text-muted-foreground md:text-sm">{row.caption}</span>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {slide.blocks.length > 0 ? (
        <div className="flex w-full gap-3">
          <div className={iconRailClass} aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col gap-10 md:gap-14">
            {slide.blocks.map((block, blockIndex) => (
              <GuidedContentBlockView
                key={`${slide.id}-${blockIndex}`}
                {...block}
                onActionLink={onSlideAction}
              />
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
