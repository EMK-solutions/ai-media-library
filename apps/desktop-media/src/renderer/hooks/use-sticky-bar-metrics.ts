import { useLayoutEffect, useState, type RefObject } from "react";

export interface StickyBarMetrics {
  barHeightPx: number;
  /** Visible width of the scrolling page, without its scrollbar. Null until it is measured. */
  paneWidthPx: number | null;
}

/**
 * Measures a sticky title bar and the scrolling page around it (`data-scroll-pane`).
 * It observes size changes only, and the state changes only with a measured value, so a burst of
 * renders from progress events cannot start an update loop.
 */
export function useStickyBarMetrics(barRef: RefObject<HTMLDivElement | null>): StickyBarMetrics {
  const [metrics, setMetrics] = useState<StickyBarMetrics>({ barHeightPx: 88, paneWidthPx: null });

  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const pane = bar.closest<HTMLElement>("[data-scroll-pane]");
    const measure = (): void => {
      const barHeightPx = Math.ceil(bar.getBoundingClientRect().height);
      const paneWidthPx = pane ? pane.clientWidth : null;
      setMetrics((current) =>
        current.barHeightPx === barHeightPx && current.paneWidthPx === paneWidthPx
          ? current
          : { barHeightPx, paneWidthPx },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    if (pane) observer.observe(pane);
    return (): void => observer.disconnect();
  }, [barRef]);

  return metrics;
}
