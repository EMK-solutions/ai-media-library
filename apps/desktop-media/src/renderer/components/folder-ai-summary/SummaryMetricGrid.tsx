import type { ReactElement, ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface SummaryMetricGridItem {
  label: ReactNode;
  value: ReactNode;
  /** Second label row, such as "Folders" under a file label. */
  subLabel?: ReactNode;
  /** Number on that second row. The value column stays numbers only. */
  subValue?: ReactNode;
  labelClassName?: string;
  valueClassName?: string;
}

export function SummaryMetricGrid({
  items,
  className,
  fitContent = false,
}: {
  items: SummaryMetricGridItem[];
  className?: string;
  /** Size the label and value columns to their text instead of stretching across the card. */
  fitContent?: boolean;
}): ReactElement | null {
  const visibleItems = items.filter((item) => item.value !== null && item.value !== undefined);
  if (visibleItems.length === 0) return null;

  return (
    <div
      className={cn(
        "inline-grid max-w-full items-start gap-x-3 gap-y-0.5 text-sm text-muted-foreground",
        fitContent ? "w-max grid-cols-[max-content_max-content]" : "grid-cols-[minmax(0,max-content)_max-content]",
        className,
      )}
    >
      {visibleItems.map((item, index) => (
        <div key={index} className="contents">
          <span
            className={cn(
              fitContent ? "whitespace-nowrap" : "min-w-0",
              "text-muted-foreground",
              item.labelClassName,
            )}
          >
            {item.label}
          </span>
          <span className={cn("whitespace-nowrap text-right tabular-nums", item.valueClassName)}>{item.value}</span>
          {item.subLabel != null || item.subValue != null ? (
            <>
              <span className="text-xs text-muted-foreground">{item.subLabel}</span>
              <span className={cn("whitespace-nowrap text-right text-xs tabular-nums", item.valueClassName)}>
                {item.subValue}
              </span>
            </>
          ) : null}
        </div>
      ))}
    </div>
  );
}
