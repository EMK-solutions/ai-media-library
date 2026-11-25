import type { ReactElement } from "react";
import type { ThumbnailMediaKindQuickFilter } from "@emk/media-metadata-core";
import { cn } from "../lib/cn";

const MEDIA_KIND_CHIP_LABEL: Record<ThumbnailMediaKindQuickFilter, string> = {
  video: "Show only videos",
  image: "Show only photos",
};

export function FolderMediaKindCountChip({
  kind,
  count,
  otherKindCount,
  selected,
  icon,
  onToggle,
}: {
  kind: ThumbnailMediaKindQuickFilter;
  count: number;
  /** The other kind must also be present; otherwise this folder is already only one kind. */
  otherKindCount: number;
  selected: boolean;
  icon: ReactElement;
  onToggle: (kind: ThumbnailMediaKindQuickFilter) => void;
}): ReactElement {
  const className = cn(
    "inline-flex h-12 items-center gap-1.5 rounded-md border bg-[#151d2e] px-2.5 py-1.5 text-xs text-[#e8eefc]",
    selected ? "border-primary" : "border-[#2a3550]",
  );
  if (count <= 0 || otherKindCount <= 0) {
    return (
      <span className={className}>
        {icon}
        <span className="text-base font-semibold leading-none">{count}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      className={cn(
        className,
        "cursor-pointer transition-colors hover:border-[#3e5378] hover:bg-[#1b273f]",
        selected && "hover:border-primary",
      )}
      aria-pressed={selected}
      aria-label={MEDIA_KIND_CHIP_LABEL[kind]}
      title={MEDIA_KIND_CHIP_LABEL[kind]}
      onClick={() => onToggle(kind)}
    >
      {icon}
      <span className="text-base font-semibold leading-none">{count}</span>
    </button>
  );
}
