import { buttonClass } from "./ui/button-class";

/** Classes of one job in the "More actions" menu: a row that unfolds, its run button and its options. */
export const analysisMenuRowClass = "flex min-h-8 w-full items-center gap-1 pr-1 text-left text-sm";
export const analysisMenuRowLabelClass =
  "flex min-h-8 min-w-0 flex-1 items-center gap-2 border-0 bg-transparent px-2 py-0 text-left focus-visible:-outline-offset-2";
export const analysisMenuOptionsClass = "ml-[15px] grid border-l border-border pl-[15px] pr-2";
export const analysisMenuOptionClass =
  "flex min-h-8 cursor-pointer items-center justify-between gap-2 text-sm text-muted-foreground";
export const analysisMenuCheckboxClass = "size-4 cursor-pointer";

/** A running job shows two icons, so the button is wider. */
export function analysisMenuRunButtonClass(running = false): string {
  return buttonClass({ size: "iconSm", className: running ? "w-auto gap-0.5 px-1" : undefined });
}
