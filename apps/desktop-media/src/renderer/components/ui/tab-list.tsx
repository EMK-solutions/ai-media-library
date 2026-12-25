import type { ReactElement, ReactNode } from "react";
import { cn } from "../../lib/cn";

export function TabList<T extends string>({
  label,
  tabs,
  activeId,
  onChange,
  className,
}: {
  /** Name of the group for screen readers. */
  label: string;
  tabs: ReadonlyArray<{ id: T; label: ReactNode }>;
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
}): ReactElement {
  return (
    <div role="tablist" aria-label={label} className={cn("flex flex-wrap gap-x-5 border-b border-border", className)}>
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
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
