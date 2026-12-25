import type { ReactElement } from "react";
import { cn } from "../../lib/cn";

export function ClassicTabs<Id extends string>({
  label,
  tabs,
  activeId,
  onChange,
  textClass,
}: {
  label: string;
  tabs: ReadonlyArray<{ id: Id; label: string }>;
  activeId: Id;
  onChange: (id: Id) => void;
  textClass: "text-lg" | "text-xl";
}): ReactElement {
  return (
    <div className="inline-flex w-fit flex-wrap gap-2 border-b border-border" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeId === tab.id}
          className={cn(
            "m-0 rounded-none border-0 border-b-2 bg-transparent px-3 py-2 font-semibold shadow-none",
            textClass,
            activeId === tab.id
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
