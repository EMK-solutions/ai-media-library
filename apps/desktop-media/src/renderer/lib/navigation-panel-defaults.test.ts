import { DEFAULT_SIDEBAR_PREFERENCES, type SidebarPreferences } from "@emk/app-nav/panel/sidebar-preferences";
import { describe, expect, expectTypeOf, it } from "vitest";
import { DEFAULT_NAVIGATION_PANEL_SETTINGS, type NavigationPanelSettings } from "../../shared/navigation-panel-settings";

/** The setting has its own type, because the main process does not import the package. */
describe("navigation panel settings and the shared panel", () => {
  it("have the same default values", () => {
    expect(DEFAULT_NAVIGATION_PANEL_SETTINGS).toEqual(DEFAULT_SIDEBAR_PREFERENCES);
  });

  it("have types that fit in both directions", () => {
    expectTypeOf<NavigationPanelSettings>().toExtend<SidebarPreferences>();
    expectTypeOf<SidebarPreferences>().toExtend<NavigationPanelSettings>();
  });
});
