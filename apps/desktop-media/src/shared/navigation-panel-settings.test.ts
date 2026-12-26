import { describe, expect, it } from "vitest";
import {
  DEFAULT_NAVIGATION_PANEL_SETTINGS,
  sameNavigationPanelSettings,
  sanitizeNavigationPanelSettings,
  type NavigationPanelSettings,
} from "./navigation-panel-settings";

/** Differs from the default in every field. */
const OWN: NavigationPanelSettings = {
  layout: "icon",
  visible: false,
  edgeReveal: true,
  floatOverPage: true,
  hideOnItemSelect: true,
};
const FIELDS = Object.keys(OWN) as (keyof NavigationPanelSettings)[];

describe("sanitizeNavigationPanelSettings", () => {
  it.each([[undefined], [null], [["icon"]], ["icon"]])("gives the default for %j", (value) => {
    expect(sanitizeNavigationPanelSettings(value)).toEqual(DEFAULT_NAVIGATION_PANEL_SETTINGS);
  });

  it("keeps a complete valid object", () => {
    expect(sanitizeNavigationPanelSettings(OWN)).toEqual(OWN);
  });

  it.each(FIELDS)("falls back only for %s with a wrong type", (field) => {
    expect(sanitizeNavigationPanelSettings({ ...OWN, [field]: 1 })).toEqual({
      ...OWN,
      [field]: DEFAULT_NAVIGATION_PANEL_SETTINGS[field],
    });
  });

  it("falls back for an unknown layout", () => {
    expect(sanitizeNavigationPanelSettings({ ...OWN, layout: "wide" })).toEqual({ ...OWN, layout: "expanded" });
  });

  it("drops unknown keys", () => {
    expect(sanitizeNavigationPanelSettings({ ...OWN, width: 400 })).toEqual(OWN);
  });

  it("turns a collapsed old sidebar into icons only", () => {
    expect(sanitizeNavigationPanelSettings(undefined, true)).toEqual({
      ...DEFAULT_NAVIGATION_PANEL_SETTINGS,
      layout: "icon",
    });
  });

  it("ignores the old value when there is a stored object", () => {
    expect(sanitizeNavigationPanelSettings({ layout: "expanded" }, true)).toEqual(DEFAULT_NAVIGATION_PANEL_SETTINGS);
    expect(sanitizeNavigationPanelSettings({}, true)).toEqual(DEFAULT_NAVIGATION_PANEL_SETTINGS);
  });

  it.each([["true"], [1], [null], [{}]])("ignores the old value %j", (legacy) => {
    expect(sanitizeNavigationPanelSettings(undefined, legacy)).toEqual(DEFAULT_NAVIGATION_PANEL_SETTINGS);
  });

  it("returns a new object in every call", () => {
    const first = sanitizeNavigationPanelSettings(undefined);
    expect(sanitizeNavigationPanelSettings(undefined)).not.toBe(first);
    expect(first).not.toBe(DEFAULT_NAVIGATION_PANEL_SETTINGS);
  });
});

describe("sameNavigationPanelSettings", () => {
  it("compares by value", () => {
    expect(sameNavigationPanelSettings(OWN, { ...OWN })).toBe(true);
  });

  it.each(FIELDS)("sees a difference in %s", (field) => {
    const other = { ...OWN, [field]: DEFAULT_NAVIGATION_PANEL_SETTINGS[field] };
    expect(sameNavigationPanelSettings(OWN, other)).toBe(false);
    expect(sameNavigationPanelSettings(other, OWN)).toBe(false);
  });
});
