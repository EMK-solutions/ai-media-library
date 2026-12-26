const GAP = 4;
const EDGE = 8;

export interface MenuPlacement {
  left: number;
  maxHeight: number;
  /** Distance from the top of the window, for a menu below its button. */
  top?: number;
  /** Distance from the bottom of the window, for a menu above its button. */
  bottom?: number;
}

/** Places a `fixed` menu on the side of its button with more room. */
export function placeMenuAtTrigger({
  trigger,
  viewport,
  menuWidth,
}: {
  trigger: { top: number; bottom: number; left: number };
  viewport: { width: number; height: number };
  menuWidth: number;
}): MenuPlacement {
  const left = Math.max(EDGE, Math.min(trigger.left, viewport.width - menuWidth - EDGE));
  const roomBelow = viewport.height - trigger.bottom;
  const roomAbove = trigger.top;
  const maxHeight = Math.max(0, Math.max(roomBelow, roomAbove) - GAP - EDGE);
  return roomBelow >= roomAbove
    ? { left, maxHeight, top: trigger.bottom + GAP }
    : { left, maxHeight, bottom: viewport.height - trigger.top + GAP };
}
