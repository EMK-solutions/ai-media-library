import { useEffect, useRef, type RefObject } from "react";
import { isDialogOpen } from "./use-dialog-focus";

/**
 * Closes a popover on a press outside and on Escape, which also gives the focus back to its button.
 * Escape goes no further, so that it does not also close a floating panel. An open list box inside comes first:
 * it closes itself, and the popover stays.
 */
export function useDismissPopover({
  open,
  wrapRef,
  onClose,
}: {
  open: boolean;
  /** Holds the button, which comes first, and the popover. */
  wrapRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}): void {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent): void => {
      if (event.target instanceof Node && wrapRef.current?.contains(event.target)) return;
      onCloseRef.current();
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      const wrap = wrapRef.current;
      // Without its button on the page there is nothing to close, and the key belongs to somebody else.
      if (event.key !== "Escape" || !wrap || isDialogOpen()) return;
      event.preventDefault();
      if (wrap.querySelector('[role="listbox"]')) return;
      event.stopPropagation();
      onCloseRef.current();
      wrap.querySelector<HTMLElement>("button")?.focus();
    };

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, wrapRef]);
}
