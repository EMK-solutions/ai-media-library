import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_NAVIGATION_PANEL_SETTINGS,
  type NavigationPanelSettings,
} from "../../shared/navigation-panel-settings";
import { createDesktopStore } from "./desktop-store";

const ICONS_ONLY: NavigationPanelSettings = { ...DEFAULT_NAVIGATION_PANEL_SETTINGS, layout: "icon" };

describe("setNavigationPanel", () => {
  it("starts with the default layout and stores a new one", () => {
    const store = createDesktopStore();
    expect(store.getState().navigationPanel).toEqual(DEFAULT_NAVIGATION_PANEL_SETTINGS);
    store.getState().setNavigationPanel(ICONS_ONLY);
    expect(store.getState().navigationPanel).toEqual(ICONS_ONLY);
  });

  it("changes nothing and tells nobody for equal values", () => {
    const store = createDesktopStore({ navigationPanel: ICONS_ONLY });
    const before = store.getState();
    const subscriber = vi.fn();
    store.subscribe(subscriber);
    before.setNavigationPanel({ ...ICONS_ONLY });
    expect(store.getState()).toBe(before);
    expect(subscriber).not.toHaveBeenCalled();
  });
});
