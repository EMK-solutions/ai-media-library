import { ChevronDown, ChevronUp, Loader2, ListPlus } from "lucide-react";
import { UI_TEXT } from "../../lib/ui-text";
import type { ReactElement } from "react";
import { buttonClass } from "../ui/button-class";

interface ProgressDockHeaderProps {
  collapsed: boolean;
  hasAnyRunningOperation: boolean;
  onToggleCollapsed: (collapsed: boolean) => void;
  /**
   * Called when the user clicks the "Run pipelines…" button. Optional so the
   * dock can render without the new affordance during early migration / tests.
   */
  onOpenRunPipelinesSheet?: () => void;
}

export function ProgressDockHeader({
  collapsed,
  hasAnyRunningOperation,
  onToggleCollapsed,
  onOpenRunPipelinesSheet,
}: ProgressDockHeaderProps): ReactElement {
  return (
    <div className="flex h-7 shrink-0 items-center justify-center px-3">
      <div className="flex items-center justify-center gap-2">
        <span className="inline-flex select-none items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-muted-foreground">
          {hasAnyRunningOperation ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : null}
          {UI_TEXT.progressPanelTitle}
        </span>
        {onOpenRunPipelinesSheet ? (
          <button
            type="button"
            className={buttonClass({ variant: "ghost", size: "sm", className: "h-5 px-1.5" })}
            title="Run pipelines"
            aria-label="Run pipelines"
            onClick={onOpenRunPipelinesSheet}
          >
            <ListPlus size={14} aria-hidden="true" />
            Run pipelines
          </button>
        ) : null}
        <button
          type="button"
          className={buttonClass({ variant: "ghost", size: "sm", className: "h-5 w-11 px-0" })}
          title={collapsed ? UI_TEXT.progressPanelExpand : UI_TEXT.progressPanelCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? UI_TEXT.progressPanelExpand : UI_TEXT.progressPanelCollapse}
          onClick={() => onToggleCollapsed(!collapsed)}
        >
          {collapsed ? (
            <ChevronUp size={14} aria-hidden="true" />
          ) : (
            <ChevronDown size={14} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
