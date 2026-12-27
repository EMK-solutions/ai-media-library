import { useEffect, type RefObject } from "react";

const ITEM_SELECTOR = '[role^="menuitem"]:not(:disabled)';

function enabledItems(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>(ITEM_SELECTOR)];
}

/** The selected item, else the first one, else the menu itself. */
function focusStart(menu: HTMLElement): void {
  const items = enabledItems(menu);
  const selected = items.find((item) => item.getAttribute("aria-checked") === "true");
  (selected ?? items[0] ?? menu).focus();
}

function nextIndex(key: string, current: number, count: number): number | null {
  switch (key) {
    case "ArrowDown":
      return (current + 1) % count;
    case "ArrowUp":
      return current <= 0 ? count - 1 : current - 1;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/**
 * Keyboard use of a popup menu: focus on open, arrows, Home, End, Escape and Tab.
 * A press outside the menu and its trigger closes it too.
 */
export function useMenuKeys({
  open,
  menuRef,
  triggerRef,
  onClose,
}: {
  open: boolean;
  menuRef: RefObject<HTMLElement | null>;
  triggerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}): void {
  // After every render, because the items can arrive after the menu opened.
  useEffect(() => {
    const menu = menuRef.current;
    if (!open || !menu) return;
    menu.tabIndex = -1;
    const active = document.activeElement;
    const waiting = active === menu || active === document.body || active === triggerRef.current;
    if (waiting) focusStart(menu);
  });

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent): void => {
      const menu = menuRef.current;
      if (!menu) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        triggerRef.current?.focus();
        onClose();
        return;
      }
      if (event.key === "Tab") {
        // Not prevented: the focus moves on from the trigger.
        triggerRef.current?.focus();
        onClose();
        return;
      }
      const items = enabledItems(menu);
      if (items.length === 0) return;
      const index = nextIndex(event.key, items.indexOf(document.activeElement as HTMLElement), items.length);
      if (index === null) return;
      event.preventDefault();
      items[index]?.focus();
    };

    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      onClose();
    };

    // Before every listener of the document: Escape must not reach the sheet that can hold the menu.
    window.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [open, menuRef, triggerRef, onClose]);
}
