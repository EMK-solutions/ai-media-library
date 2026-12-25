import { FoldVertical, UnfoldVertical } from "lucide-react";
import type { ReactElement } from "react";
import type { SummaryCardDetailLevel } from "../../../shared/ipc";
import { UI_TEXT } from "../../lib/ui-text";
import { buttonClass } from "../ui/button-class";

export function SummaryCardDetailToggle({
  level,
  onChange,
}: {
  level: SummaryCardDetailLevel;
  onChange: (level: SummaryCardDetailLevel) => void;
}): ReactElement {
  const expanded = level === "details";
  const Icon = expanded ? FoldVertical : UnfoldVertical;
  const label = expanded ? UI_TEXT.summaryCardCollapseDetails : UI_TEXT.summaryCardExpandDetails;
  return (
    <button
      type="button"
      className={buttonClass({ variant: "ghost", size: "icon" })}
      title={label}
      aria-label={label}
      aria-pressed={expanded}
      onClick={() => onChange(expanded ? "summary" : "details")}
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}
