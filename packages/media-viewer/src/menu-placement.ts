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

/**
 * Places a `fixed` menu below its button when it fits there, otherwise on the side with more room.
 * Without `menuHeight` it always takes the side with more room.
 */
export function placeMenuAtTrigger({
  trigger,
  viewport,
  menuWidth,
  menuHeight,
  openUpwards,
}: {
  trigger: { top: number; bottom: number; left: number };
  viewport: { width: number; height: number };
  menuWidth: number;
  /** The largest height that its content can have, so that the direction is right for all of it. */
  menuHeight?: number;
  /** Keeps the direction of an open menu, for example while the page scrolls. */
  openUpwards?: boolean;
}): MenuPlacement {
  const left = Math.max(EDGE, Math.min(trigger.left, viewport.width - menuWidth - EDGE));
  const roomBelow = Math.max(0, viewport.height - trigger.bottom - GAP - EDGE);
  const roomAbove = Math.max(0, trigger.top - GAP - EDGE);
  const fitsBelow = menuHeight !== undefined && menuHeight <= roomBelow;
  const upwards = openUpwards ?? (!fitsBelow && roomAbove > roomBelow);
  return upwards
    ? { left, maxHeight: roomAbove, bottom: viewport.height - trigger.top + GAP }
    : { left, maxHeight: roomBelow, top: trigger.bottom + GAP };
}
