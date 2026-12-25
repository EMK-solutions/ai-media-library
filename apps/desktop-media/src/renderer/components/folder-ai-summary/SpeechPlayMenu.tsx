import { useEffect, useRef, useState, type ReactElement } from "react";
import { UI_TEXT } from "../../lib/ui-text";
import { PopoverMenu, PopoverMenuItem } from "../popover-menu";
import { JobActionButton, jobActionState } from "./JobActionButton";

export function SpeechPlayMenu({
  disabled,
  pending,
  queued,
  onSpeechToText,
  onAddToSearch,
}: {
  disabled: boolean;
  pending: boolean;
  queued: boolean;
  onSpeechToText: () => void;
  onAddToSearch: () => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (event: MouseEvent): void => {
      const el = wrapRef.current;
      if (el && !el.contains(event.target as Node)) setOpen(false);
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
        ariaLabel={UI_TEXT.folderAiSummarySpeechPlayMenu}
        title={UI_TEXT.folderAiSummarySpeechPlayMenu}
        state={jobActionState({ pending, queued })}
        disabled={disabled}
        menuOpen={open}
        onClick={() => setOpen((value) => !value)}
      />
      {open ? (
        <PopoverMenu anchored="start" label={UI_TEXT.folderAiSummarySpeechPlayMenu} className="min-w-[240px]">
          <PopoverMenuItem label={UI_TEXT.folderAiSummarySpeechPlaySpeech} onClick={chooseSpeech} />
          <PopoverMenuItem label={UI_TEXT.folderAiSummarySpeechPlayAddSearch} onClick={chooseSearch} />
        </PopoverMenu>
      ) : null}
    </div>
  );

  function chooseSpeech(): void {
    setOpen(false);
    onSpeechToText();
  }

  function chooseSearch(): void {
    setOpen(false);
    onAddToSearch();
  }
}
