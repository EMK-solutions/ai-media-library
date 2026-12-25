import type { ReactElement, ReactNode } from "react";

/** Grid of dashboard cards. Every section uses it, so cards line up down the page. */
export function SummaryCardGroup({ children }: { children: ReactNode }): ReactElement {
  return <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-3">{children}</div>;
}
