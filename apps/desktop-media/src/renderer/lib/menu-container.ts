/**
 * Where a menu is mounted, so that no parent cuts it. In a narrow window the panel is a modal sheet. The rest of
 * the page takes no clicks and no focus then, so a menu that opens from the sheet has to be inside it.
 */
export function menuContainer(trigger: Element | null): Element {
  return trigger?.closest('[data-sidebar="sidebar"][data-mobile="true"]') ?? document.body;
}
