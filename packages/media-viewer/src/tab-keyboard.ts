import type { KeyboardEvent } from "react";

function nextTabIndex(key: string, current: number, count: number): number | null {
  switch (key) {
    case "ArrowLeft":
      return (current - 1 + count) % count;
    case "ArrowRight":
      return (current + 1) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/**
 * Left, Right, Home and End in a `role="tablist"`. Focuses the next tab and returns its position, or null for
 * every other key. The key stops here, because arrows also change the photo in the viewer.
 */
export function focusTabByKey(event: KeyboardEvent<HTMLElement>): number | null {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const current = tabs.findIndex((tab) => tab.contains(event.target as Node));
  if (current < 0) return null;
  const next = nextTabIndex(event.key, current, tabs.length);
  if (next === null) return null;
  event.preventDefault();
  event.stopPropagation();
  tabs[next]?.focus();
  return next;
}
