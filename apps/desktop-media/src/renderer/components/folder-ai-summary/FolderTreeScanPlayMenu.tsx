import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import type { ScanFolderMetadataScope } from "../../../shared/ipc";
import { PopoverMenu, PopoverMenuItem, PopoverMenuLabel } from "../popover-menu";
import { UI_TEXT } from "../../lib/ui-text";
import { JobActionButton } from "./JobActionButton";

export function FolderTreeScanPlayMenu({
  ariaLabel,
  disabled,
  pending,
  catchUpDisabled,
  onChoose,
}: {
  ariaLabel: string;
  disabled: boolean;
  pending: boolean;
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
    <div className="flex shrink-0" ref={wrapRef}>
      <JobActionButton
        ariaLabel={ariaLabel}
        title="Run folder scan"
        state={pending ? "running" : "idle"}
        disabled={disabled}
        menuOpen={open}
        onClick={() => setOpen((value) => !value)}
      />
      {open ? (
        <PopoverMenu anchored="start" label={UI_TEXT.folderAiSummaryFolderScanMenuTitle} className="min-w-[280px]">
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
