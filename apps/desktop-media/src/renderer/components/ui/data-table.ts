/** Classes of a data table. Cells with numbers add `text-right tabular-nums`. */
export const dataTableFrameClass = "overflow-clip rounded-lg border border-border bg-card";
export const dataTableClass = "w-full border-collapse text-sm";
export const dataTableHeadCellClass =
  "border-b border-border bg-card px-3 py-2 text-left text-sm font-medium text-muted-foreground";
export const dataTableCellClass = "border-b border-border px-3 py-2 align-top";

/** A selected row has no hover color, because red text would be hard to read on it. */
export function dataTableRowClass(options?: { selected?: boolean }): string {
  return options?.selected ? "bg-tint" : "hover:bg-accent";
}

/**
 * Head cell that stays under the sticky title bar of the dashboard. The 1px overlap hides rounding gaps.
 * Cell edges fall between screen pixels and are painted half transparent. `before` is a solid layer behind the
 * text that overlaps the bar and the next cell, so rows never shine through.
 */
export const dataTableStickyHeadCellClass = `${dataTableHeadCellClass} sticky z-[2] [top:calc(var(--folder-ai-sticky-stack-offset,88px)_-_1px)] before:absolute before:-inset-x-px before:-top-0.5 before:bottom-0 before:-z-10 before:bg-card before:content-['']`;
export const dataTableNumberClass = "whitespace-nowrap text-right tabular-nums";
