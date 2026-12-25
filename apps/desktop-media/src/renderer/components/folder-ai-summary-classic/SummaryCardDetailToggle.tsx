import { FoldVertical, UnfoldVertical } from "lucide-react";
import type { ReactElement } from "react";
import type { SummaryCardDetailLevel } from "../../../shared/ipc";
import { UI_TEXT } from "../../lib/ui-text";
import { summaryCardActionButtonClass } from "./SummaryActionCard";

const DETAIL_ICON_SIZE = 25;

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
      className={summaryCardActionButtonClass}
      title={label}
      aria-label={label}
      aria-pressed={expanded}
      onClick={() => onChange(expanded ? "summary" : "details")}
    >
      <Icon size={DETAIL_ICON_SIZE} aria-hidden="true" />
    </button>
  );
}
