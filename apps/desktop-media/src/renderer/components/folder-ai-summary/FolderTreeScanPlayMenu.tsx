import { Loader2, Play } from "lucide-react";
import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import type { ScanFolderMetadataScope } from "../../../shared/ipc";
import { cn } from "../../lib/cn";
import { PopoverMenu, PopoverMenuItem, PopoverMenuLabel } from "../popover-menu";
import { UI_TEXT } from "../../lib/ui-text";

export function FolderTreeScanPlayMenu({
  ariaLabel,
  disabled,
  pending,
  playToneClass,
  catchUpDisabled,
  onChoose,
}: {
  ariaLabel: string;
  disabled: boolean;
  pending: boolean;
  playToneClass: string;
  catchUpDisabled: boolean;
  onChoose: (scope: ScanFolderMetadataScope) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (event: MouseEvent): void => {
      const el = wrapRef.current;
      if (el && !el.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return (): void => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative flex shrink-0" ref={wrapRef}>
      <button
        type="button"
        className={cn(
          "inline-flex h-10 w-10 shrink-0 appearance-none items-center justify-center border-0 bg-transparent p-0 shadow-none outline-hidden ring-0 transition-all duration-150 ease-out hover:scale-125 disabled:cursor-not-allowed disabled:opacity-50",
          playToneClass,
        )}
        title="Run folder scan"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
      >
        {pending ? (
          <Loader2 size={25} className="animate-spin" aria-hidden="true" />
        ) : (
          <Play size={25} aria-hidden="true" />
        )}
      </button>
      {open ? (
        <PopoverMenu anchored label={UI_TEXT.folderAiSummaryFolderScanMenuTitle} className="min-w-[280px]">
          <PopoverMenuLabel emphasis>{UI_TEXT.folderAiSummaryFolderScanMenuTitle}</PopoverMenuLabel>
          <PopoverMenuItem
            label={UI_TEXT.folderAiSummaryFolderScanOnlyChanges}
            description={UI_TEXT.folderAiSummaryFolderScanOnlyChangesHint}
            disabled={catchUpDisabled}
            onClick={() => {
              onChoose("incremental");
              setOpen(false);
            }}
          />
          <PopoverMenuItem
            label={UI_TEXT.folderAiSummaryFolderScanFullTree}
            onClick={() => {
              onChoose("full");
              setOpen(false);
            }}
          />
        </PopoverMenu>
      ) : null}
    </div>
  );
}
