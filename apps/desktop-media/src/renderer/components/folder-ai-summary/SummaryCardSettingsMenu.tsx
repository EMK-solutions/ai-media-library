import { Check, Info, Settings, Square } from "lucide-react";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { UI_TEXT } from "../../lib/ui-text";
import { cn } from "../../lib/cn";
import { summaryCardActionButtonClass } from "./SummaryActionCard";
import { summaryCardPopoverClass } from "./summary-card-popover";
import type { SummaryCardDetailLevel } from "../../../shared/ipc";
import type { SummaryCardToneMode } from "./summary-card-formatters";

const MENU_ICON_SIZE = 25;
const MENU_ICON_BOX = "inline-flex h-[25px] w-[25px] shrink-0 items-center justify-center";

const COLOR_OPTIONS: Array<{ value: SummaryCardToneMode; label: string }> = [
  { value: "balanced", label: UI_TEXT.summaryCardColorBalanced },
  { value: "primary", label: UI_TEXT.summaryCardColorPrimary },
  { value: "worst", label: UI_TEXT.summaryCardColorWorst },
];

const DETAIL_OPTIONS: Array<{ value: SummaryCardDetailLevel; label: string }> = [
  { value: "summary", label: UI_TEXT.summaryCardDetailSummary },
  { value: "details", label: UI_TEXT.summaryCardDetailDetails },
];

function MenuChoice({
  label,
  selected,
  onChoose,
}: {
  label: string;
  selected: boolean;
  onChoose: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-2 text-left text-sm text-foreground hover:bg-accent hover:text-accent-foreground"
      onClick={onChoose}
    >
      <span className={MENU_ICON_BOX}>
        {selected ? <Check size={MENU_ICON_SIZE} aria-hidden="true" /> : null}
      </span>
      {label}
    </button>
  );
}

export function SummaryCardSettingsMenu({
  toneMode,
  onToneModeChange,
  detailLevel,
  onDetailLevelChange,
  onInfoClick,
  toggle,
}: {
  toneMode?: SummaryCardToneMode;
  onToneModeChange?: (mode: SummaryCardToneMode) => void;
  /** Saved default. The title-row toggle does not change this check. */
  detailLevel?: SummaryCardDetailLevel;
  onDetailLevelChange?: (level: SummaryCardDetailLevel) => void;
  onInfoClick?: () => void;
  /** A setting shared with the Settings page. Stays available while the menu is open. */
  toggle?: { label: string; checked: boolean; onChange: (next: boolean) => void };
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
    <div className="relative flex shrink-0" ref={wrapRef}>
      <button
        type="button"
        className={summaryCardActionButtonClass}
        title={UI_TEXT.summaryCardSettings}
        aria-label={UI_TEXT.summaryCardSettings}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Settings size={MENU_ICON_SIZE} aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={UI_TEXT.summaryCardSettings}
          className={cn(summaryCardPopoverClass, "min-w-[280px]")}
        >
          {onInfoClick ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-2 text-left text-sm text-foreground hover:bg-accent hover:text-accent-foreground"
              onClick={() => {
                onInfoClick();
                setOpen(false);
              }}
            >
              <span className={MENU_ICON_BOX}>
                <Info size={MENU_ICON_SIZE} aria-hidden="true" />
              </span>
              {UI_TEXT.summaryCardSettingsInfo}
            </button>
          ) : null}
          {onInfoClick && (toggle || onDetailLevelChange || onToneModeChange) ? (
            <div role="separator" className="my-1 border-t border-border" />
          ) : null}
          {toggle ? (
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={toggle.checked}
              className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-2 text-left text-sm text-foreground hover:bg-accent hover:text-accent-foreground"
              onClick={() => toggle.onChange(!toggle.checked)}
            >
              <span className={MENU_ICON_BOX}>
                {toggle.checked ? (
                  <Check size={MENU_ICON_SIZE} aria-hidden="true" />
                ) : (
                  <Square size={MENU_ICON_SIZE} aria-hidden="true" />
                )}
              </span>
              {toggle.label}
            </button>
          ) : null}
          {onDetailLevelChange && detailLevel ? (
            <>
              <div className="px-3 py-1 text-xs text-muted-foreground">{UI_TEXT.summaryCardDetailLevel}</div>
              {DETAIL_OPTIONS.map((option) => (
                <MenuChoice
                  key={option.value}
                  label={option.label}
                  selected={option.value === detailLevel}
                  onChoose={() => {
                    onDetailLevelChange(option.value);
                    setOpen(false);
                  }}
                />
              ))}
            </>
          ) : null}
          {onToneModeChange && toneMode ? (
            <>
              {onDetailLevelChange ? <div role="separator" className="my-1 border-t border-border" /> : null}
              <div className="px-3 py-1 text-xs text-muted-foreground">{UI_TEXT.summaryCardColor}</div>
              {COLOR_OPTIONS.map((option) => (
                <MenuChoice
                  key={option.value}
                  label={option.label}
                  selected={option.value === toneMode}
                  onChoose={() => {
                    onToneModeChange(option.value);
                    setOpen(false);
                  }}
                />
              ))}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
