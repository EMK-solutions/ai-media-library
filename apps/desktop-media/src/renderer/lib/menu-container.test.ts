// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { menuContainer } from "./menu-container";

/** The sidebar element with a trigger inside. */
function addSidebar(attributes: Record<string, string>): { sidebar: Element; trigger: Element } {
  const sidebar = document.createElement("div");
  for (const [name, value] of Object.entries(attributes)) sidebar.setAttribute(name, value);
  sidebar.innerHTML = "<div><button>More</button></div>";
  document.body.append(sidebar);
  return { sidebar, trigger: sidebar.querySelector("button")! };
}

describe("menuContainer", () => {
  afterEach(() => document.body.replaceChildren());

  it("is the open sheet for a trigger inside it", () => {
    const { sidebar, trigger } = addSidebar({ "data-sidebar": "sidebar", "data-mobile": "true" });
    expect(menuContainer(trigger)).toBe(sidebar);
  });

  it("is the body for a trigger in the docked panel, also next to a sheet", () => {
    addSidebar({ "data-sidebar": "sidebar", "data-mobile": "true" });
    const { trigger } = addSidebar({ "data-sidebar": "sidebar" });
    expect(menuContainer(trigger)).toBe(document.body);
  });

  it("is the body without a trigger", () => {
    expect(menuContainer(null)).toBe(document.body);
  });
});
