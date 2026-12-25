import type { ReactElement } from "react";
import type { ThumbnailMediaKindQuickFilter } from "@emk/media-metadata-core";
import { cn } from "../lib/cn";
import { buttonClass } from "./ui/button-class";

const MEDIA_KIND_CHIP_LABEL: Record<ThumbnailMediaKindQuickFilter, string> = {
  video: "Show only videos",
  image: "Show only photos",
};

const MEDIA_KIND_WORD: Record<ThumbnailMediaKindQuickFilter, { one: string; many: string }> = {
  video: { one: "video", many: "videos" },
  image: { one: "photo", many: "photos" },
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
  const word = count === 1 ? MEDIA_KIND_WORD[kind].one : MEDIA_KIND_WORD[kind].many;
  const content = (
    <>
      {icon}
      <span className={cn("text-base font-semibold tabular-nums", !selected && "text-foreground")}>{count}</span>
      <span className="sr-only">{word}</span>
    </>
  );
  if (count <= 0 || otherKindCount <= 0) {
    return (
      <span className="inline-flex h-8 items-center gap-2" title={`${count} ${word}`}>
        {content}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={buttonClass({ variant: "ghost", size: "sm", selected, className: "h-8 gap-2 font-normal" })}
      aria-pressed={selected}
      aria-label={MEDIA_KIND_CHIP_LABEL[kind]}
      title={MEDIA_KIND_CHIP_LABEL[kind]}
      onClick={() => onToggle(kind)}
    >
      {content}
    </button>
  );
}
