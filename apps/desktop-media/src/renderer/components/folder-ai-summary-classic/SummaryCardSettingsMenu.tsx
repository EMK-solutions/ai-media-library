import { Info, Settings } from "lucide-react";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { UI_TEXT } from "../../lib/ui-text";
import { summaryCardActionButtonClass } from "./SummaryActionCard";
import {
  POPOVER_MENU_ICON_SIZE,
  PopoverMenu,
  PopoverMenuCheckbox,
  PopoverMenuItem,
  PopoverMenuLabel,
  PopoverMenuRadio,
  PopoverMenuSeparator,
} from "../popover-menu";
import type { SummaryCardDetailLevel } from "../../../shared/ipc";
import type { SummaryCardToneMode } from "../folder-ai-summary/summary-card-formatters";

const COLOR_OPTIONS: Array<{ value: SummaryCardToneMode; label: string }> = [
  { value: "balanced", label: UI_TEXT.summaryCardColorBalanced },
  { value: "primary", label: UI_TEXT.summaryCardColorPrimary },
  { value: "worst", label: UI_TEXT.summaryCardColorWorst },
];

const DETAIL_OPTIONS: Array<{ value: SummaryCardDetailLevel; label: string }> = [
  { value: "summary", label: UI_TEXT.summaryCardDetailSummary },
  { value: "details", label: UI_TEXT.summaryCardDetailDetails },
];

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
        <Settings size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />
      </button>
      {open ? (
        <PopoverMenu anchored label={UI_TEXT.summaryCardSettings} className="min-w-[280px]">
          {onInfoClick ? (
            <PopoverMenuItem
              label={UI_TEXT.summaryCardSettingsInfo}
              icon={<Info size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
              onClick={() => {
                onInfoClick();
                setOpen(false);
              }}
            />
          ) : null}
          {onInfoClick && (toggle || onDetailLevelChange || onToneModeChange) ? <PopoverMenuSeparator /> : null}
          {toggle ? (
            <PopoverMenuCheckbox
              label={toggle.label}
              checked={toggle.checked}
              onChange={toggle.onChange}
            />
          ) : null}
          {onDetailLevelChange && detailLevel ? (
            <>
              <PopoverMenuLabel>{UI_TEXT.summaryCardDetailLevel}</PopoverMenuLabel>
              {DETAIL_OPTIONS.map((option) => (
                <PopoverMenuRadio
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
              {onDetailLevelChange ? <PopoverMenuSeparator /> : null}
              <PopoverMenuLabel>{UI_TEXT.summaryCardColor}</PopoverMenuLabel>
              {COLOR_OPTIONS.map((option) => (
                <PopoverMenuRadio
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
        </PopoverMenu>
      ) : null}
    </div>
  );
}
