import { Check, Square } from "lucide-react";
import type { CSSProperties, ReactElement, ReactNode, Ref } from "react";
import { cn } from "../lib/cn";

export const POPOVER_MENU_ICON_SIZE = 16;

/** Visual shell shared by folder menus and dashboard card menus. The classic dashboard has its own copy. */
export const popoverMenuClass =
  "overflow-hidden rounded-lg border border-border bg-popover py-1 text-popover-foreground shadow-md";

/** Same shell, anchored under a card icon button. */
export const popoverMenuAnchoredClass = cn(popoverMenuClass, "absolute right-0 top-full z-50 mt-1");
/** Same shell, under the action row of a card. The row is `relative`, so a menu near the page edge stays visible. */
const popoverMenuAnchoredStartClass = cn(popoverMenuClass, "absolute left-0 top-full z-50 mt-1");

const itemClass =
  // The menu cuts its content, so the focus mark is drawn inside the item.
  "flex w-full cursor-pointer items-center gap-2 rounded-none border-0 bg-transparent px-3 py-1.5 text-left text-sm text-foreground hover:bg-accent focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";

const iconBoxClass = "inline-flex h-4 min-w-4 shrink-0 items-center justify-center gap-0.5";

export function PopoverMenu({
  label,
  children,
  className,
  anchored = false,
  menuRef,
  style,
  sidebarTreeMenu = false,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  /** `"start"` lines the menu up with the left edge of its container, `true` with the right edge. */
  anchored?: boolean | "start";
  menuRef?: Ref<HTMLDivElement | null>;
  style?: CSSProperties;
  sidebarTreeMenu?: boolean;
}): ReactElement {
  const anchoredClass = anchored === "start" ? popoverMenuAnchoredStartClass : popoverMenuAnchoredClass;
  return (
    <div
      ref={menuRef}
      role="menu"
      // The shared panel looks for this mark: a floating panel stays while a menu is open.
      data-state="open"
      aria-label={label}
      className={cn(anchored ? anchoredClass : popoverMenuClass, className)}
      style={style}
      data-sidebar-tree-menu={sidebarTreeMenu ? "" : undefined}
    >
      {children}
    </div>
  );
}

export function PopoverMenuItem({
  label,
  onClick,
  icon,
  trailing,
  description,
  disabled = false,
  title,
}: {
  label: string;
  onClick: () => void;
  icon?: ReactNode;
  trailing?: ReactNode;
  description?: string;
  disabled?: boolean;
  title?: string;
}): ReactElement {
  return (
    <button
      type="button"
      role="menuitem"
      className={itemClass}
      disabled={disabled}
      title={title}
      onClick={() => {
        if (!disabled) onClick();
      }}
    >
      {icon ? <span className={cn(iconBoxClass, "text-muted-foreground")}>{icon}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span>{label}</span>
        {description ? <span className="text-xs text-muted-foreground">{description}</span> : null}
      </span>
      {trailing ? <span className={cn(iconBoxClass, "text-muted-foreground")}>{trailing}</span> : null}
    </button>
  );
}

export function PopoverMenuCheckbox({
  label,
  checked,
  disabled = false,
  onChange,
  testId,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  testId?: string;
}): ReactElement {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      data-testid={testId}
      className={itemClass}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
    >
      <span className={iconBoxClass}>
        {checked ? (
          <Check size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" className="text-primary" />
        ) : (
          <Square size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" className="text-muted-foreground" />
        )}
      </span>
      <span className="min-w-0 flex-1">{label}</span>
    </button>
  );
}

export function PopoverMenuRadio({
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
      className={itemClass}
      onClick={onChoose}
    >
      <span className={iconBoxClass}>
        {selected ? <Check size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" className="text-primary" /> : null}
      </span>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{label}</span>
    </button>
  );
}

export function PopoverMenuSeparator({ className }: { className?: string } = {}): ReactElement {
  return <div role="separator" className={cn("my-1 border-t border-border", className)} />;
}

export function PopoverMenuLabel({
  children,
  emphasis = false,
}: {
  children: ReactNode;
  emphasis?: boolean;
}): ReactElement {
  return (
    <div
      className={
        emphasis
          ? "px-3 py-1.5 text-xs font-semibold text-muted-foreground"
          : "px-3 py-1 text-xs text-muted-foreground"
      }
    >
      {children}
    </div>
  );
}
