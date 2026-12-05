import type { ReactElement } from "react";
import type { SemanticSearchMediaKind } from "@emk/media-store";
import { cn } from "../lib/cn";

const optionClass = (active: boolean): string =>
  cn(
    "flex cursor-pointer select-none items-center gap-1 text-xs text-ai-search-text/80",
    active && "font-medium text-ai-search-text",
  );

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
      <span className="text-xs text-ai-search-muted">Show</span>
      {options.map((option) => (
        <label key={option.id} className={optionClass(props.value === option.id)}>
          <input
            type="radio"
            className="cursor-pointer accent-[#6e9fff]"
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
