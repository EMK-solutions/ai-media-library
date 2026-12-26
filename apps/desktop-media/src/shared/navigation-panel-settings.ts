/**
 * How the left panel shows. The fields equal `SidebarPreferences` of `@emk/app-nav`, so the values pass
 * through without a mapping. This file does not import the package, because the main process uses it too.
 */
export interface NavigationPanelSettings {
  layout: "expanded" | "icon";
  visible: boolean;
  edgeReveal: boolean;
  floatOverPage: boolean;
  hideOnItemSelect: boolean;
}

export const DEFAULT_NAVIGATION_PANEL_SETTINGS: NavigationPanelSettings = {
  layout: "expanded",
  visible: true,
  edgeReveal: false,
  floatOverPage: false,
  hideOnItemSelect: false,
};

/** Takes each valid field. Without a stored object, a collapsed old sidebar becomes icons only. */
export function sanitizeNavigationPanelSettings(
  value: unknown,
  legacySidebarCollapsed?: unknown,
): NavigationPanelSettings {
  const defaults = DEFAULT_NAVIGATION_PANEL_SETTINGS;
  if (!isStoredObject(value)) {
    return { ...defaults, layout: legacySidebarCollapsed === true ? "icon" : defaults.layout };
  }
  const flag = (field: "visible" | "edgeReveal" | "floatOverPage" | "hideOnItemSelect"): boolean => {
    const stored = value[field];
    return typeof stored === "boolean" ? stored : defaults[field];
  };
  return {
    layout: value.layout === "expanded" || value.layout === "icon" ? value.layout : defaults.layout,
    visible: flag("visible"),
    edgeReveal: flag("edgeReveal"),
    floatOverPage: flag("floatOverPage"),
    hideOnItemSelect: flag("hideOnItemSelect"),
  };
}

export function sameNavigationPanelSettings(a: NavigationPanelSettings, b: NavigationPanelSettings): boolean {
  return (
    a.layout === b.layout &&
    a.visible === b.visible &&
    a.edgeReveal === b.edgeReveal &&
    a.floatOverPage === b.floatOverPage &&
    a.hideOnItemSelect === b.hideOnItemSelect
  );
}

function isStoredObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
