import { useEffect, useInsertionEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** Open dialogs, the last one is on top. Only that one handles Tab. */
const openDialogs: HTMLElement[] = [];

function keepTabInside(event: KeyboardEvent, dialog: HTMLElement): void {
  const focusable = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!first || !last) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  const active = document.activeElement;
  const outside = active === dialog || !dialog.contains(active);
  if (event.shiftKey && (outside || active === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (outside || active === last)) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Keyboard focus of a modal dialog: Tab stays inside, and closing gives the focus back.
 * The element needs `tabIndex={-1}`. It gets the focus on open, unless something inside has it already.
 */
export function useDialogFocus(open: boolean): RefObject<HTMLDivElement | null> {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousRef = useRef<Element | null>(null);

  // Runs before React applies `autoFocus` inside the dialog, so this is still the element that opened it.
  useInsertionEffect(() => {
    if (open) previousRef.current = document.activeElement;
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const previous = previousRef.current;
    openDialogs.push(dialog);
    if (!dialog.contains(document.activeElement)) dialog.focus();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Tab" && openDialogs.at(-1) === dialog) keepTabInside(event, dialog);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      openDialogs.splice(openDialogs.indexOf(dialog), 1);
      const active = document.activeElement;
      const focusIsFree = active === null || active === document.body || dialog.contains(active);
      if (focusIsFree && previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open]);

  return dialogRef;
}
