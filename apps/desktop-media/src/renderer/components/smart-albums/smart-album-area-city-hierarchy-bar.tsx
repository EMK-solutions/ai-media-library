import { type ReactElement } from "react";
import {
  formatHierarchySegmentLabel,
  toggleSmartPlaceHierarchyLevel,
  type SmartPlaceHierarchyLevels,
} from "../../lib/smart-place-hierarchy";
import { buttonClass } from "../ui/button-class";

export function SmartAlbumAreaCityHierarchyBar({
  levels,
  onLevelsChange,
}: {
  levels: SmartPlaceHierarchyLevels;
  onLevelsChange: (next: SmartPlaceHierarchyLevels) => void;
}): ReactElement {
  const onToggle = (key: "area1" | "area2" | "city"): void => {
    const next = toggleSmartPlaceHierarchyLevel(levels, key);
    if (next) {
      onLevelsChange(next);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm font-medium">{formatHierarchySegmentLabel("country")}</span>
      {(["area1", "area2", "city"] as const).map((key) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <span className="text-sm text-muted-foreground">&gt;</span>
          <button
            type="button"
            onClick={() => onToggle(key)}
            className={buttonClass({ size: "sm", selected: levels[key] })}
            aria-pressed={levels[key]}
          >
            {formatHierarchySegmentLabel(key)}
          </button>
        </span>
      ))}
    </div>
  );
}
