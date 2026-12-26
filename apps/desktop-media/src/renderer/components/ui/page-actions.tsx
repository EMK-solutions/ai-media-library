import type { ReactElement, ReactNode } from "react";
import { PageHeaderActions } from "@emk/app-nav";

/**
 * The actions of a page, in the top bar. The page renders them itself, so they rerender only with the page.
 * Without the frame, as in component tests, they appear in place.
 */
export function PageActions({ children }: { children: ReactNode }): ReactElement {
  return (
    <PageHeaderActions>
      <div className="flex shrink-0 items-center gap-1 whitespace-nowrap">{children}</div>
    </PageHeaderActions>
  );
}
