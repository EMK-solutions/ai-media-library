import type { ReactElement } from "react";
import type { SemanticSearchMediaKind } from "@emk/media-store";

const optionClass = "flex cursor-pointer select-none items-center gap-1.5 text-sm";

export function SemanticSearchMediaKindControl(props: {
  value: SemanticSearchMediaKind;
  onChange: (kind: SemanticSearchMediaKind) => void;
}): ReactElement {
  const options: Array<{ id: SemanticSearchMediaKind; label: string }> = [
    { id: "all", label: "All" },
    { id: "image", label: "Photos" },
    { id: "video", label: "Videos" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1" role="radiogroup" aria-label="Search media">
      <span className="text-sm text-muted-foreground">Show</span>
      {options.map((option) => (
        <label key={option.id} className={optionClass}>
          <input
            type="radio"
            className="cursor-pointer"
            name="semantic-media-kind"
            value={option.id}
            checked={props.value === option.id}
            onChange={() => props.onChange(option.id)}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
