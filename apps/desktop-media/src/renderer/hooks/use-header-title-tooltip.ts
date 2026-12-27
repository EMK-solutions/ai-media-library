import { useLayoutEffect } from "react";

/**
 * The tooltip of the title in the top bar. `AppShell` has no property for it, so this writes the
 * attribute itself. React does not manage it, and no state changes.
 */
export function useHeaderTitleTooltip(tooltip: string): void {
  useLayoutEffect(() => {
    document.querySelector("main > header > h1")?.setAttribute("title", tooltip);
  }, [tooltip]);
}
