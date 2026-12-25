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
