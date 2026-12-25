import type { ReactElement, ReactNode } from "react";
import { focusTabByKey } from "@emk/media-viewer";
import { cn } from "../../lib/cn";

function tabDomId(panelId: string, tabId: string): string {
  return `${panelId}-${tabId}`;
}

/** For the element that shows the content of the active tab. Pass the same `panelId` to `TabList`. */
export function tabPanelProps(
  panelId: string,
  activeId: string,
): { role: "tabpanel"; id: string; "aria-labelledby": string } {
  return { role: "tabpanel", id: panelId, "aria-labelledby": tabDomId(panelId, activeId) };
}

/** Tab stops at the active tab only. Left, Right, Home and End open the other ones. */
export function TabList<T extends string>({
  label,
  tabs,
  activeId,
  onChange,
  panelId,
  className,
}: {
  /** Name of the group for screen readers. */
  label: string;
  tabs: ReadonlyArray<{ id: T; label: ReactNode }>;
  activeId: T;
  onChange: (id: T) => void;
  /** Id of the element with `tabPanelProps`. Left out when the content is in another component. */
  panelId?: string;
  className?: string;
}): ReactElement {
  // Without an active tab the first one takes the focus, so the keyboard can reach the list.
  const tabStopId = tabs.some((tab) => tab.id === activeId) ? activeId : tabs[0]?.id;
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("flex flex-wrap gap-x-5 border-b border-border", className)}
      onKeyDown={(event) => {
        const next = tabs[focusTabByKey(event) ?? -1];
        if (next && next.id !== activeId) onChange(next.id);
      }}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={panelId === undefined ? undefined : tabDomId(panelId, tab.id)}
            aria-selected={selected}
            aria-controls={selected ? panelId : undefined}
            tabIndex={tab.id === tabStopId ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              "-mb-px rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 py-2 text-sm text-muted-foreground hover:bg-transparent hover:text-foreground",
              selected && "border-primary font-semibold text-foreground",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
