// @vitest-environment jsdom

import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import type { NavigationDestination } from "../../types/navigation-types";
import { createAppPanelLink } from "./app-panel-link";

function setup(href = "/people") {
  const calls: string[] = [];
  const openDestination = vi.fn<(destination: NavigationDestination) => void>(() => void calls.push("open"));
  const onClick = vi.fn(() => void calls.push("click"));
  const ref = createRef<HTMLAnchorElement>();
  const Link = createAppPanelLink(openDestination);
  render(
    <Link href={href} ref={ref} className="row" aria-current="page" onClick={onClick}>
      People
    </Link>,
  );
  return { calls, openDestination, onClick, ref, link: screen.getByRole("link", { name: "People" }) };
}

describe("createAppPanelLink", () => {
  afterEach(cleanup);

  it.each([
    ["a click", {}],
    ["a click with Ctrl", { ctrlKey: true }],
    ["a click with Shift", { shiftKey: true }],
    // The browser turns Enter on a link into a click without a pointer.
    ["Enter", { detail: 0 }],
  ])("opens the page in the app on %s, after the panel's own handler", (_name, init) => {
    const { calls, openDestination, link } = setup();
    const event = createEvent.click(link, init);
    fireEvent(link, event);
    expect(event.defaultPrevented).toBe(true);
    expect(openDestination.mock.calls).toEqual([[{ id: "people" }]]);
    expect(calls).toEqual(["click", "open"]);
  });

  it("does nothing on a middle click", () => {
    const { calls, link } = setup();
    const event = new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 });
    fireEvent(link, event);
    expect(event.defaultPrevented).toBe(true);
    expect(calls).toEqual([]);
  });

  it("opens nothing for an unknown path", () => {
    const { calls, link } = setup("/unknown");
    const event = createEvent.click(link);
    fireEvent(link, event);
    expect(event.defaultPrevented).toBe(true);
    expect(calls).toEqual(["click"]);
  });

  it("passes on what the panel gives the link", () => {
    const { link, ref } = setup();
    expect(ref.current).toBe(link);
    expect(link).toHaveClass("row");
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link).toHaveAttribute("href", "/people");
    expect(link).toHaveAttribute("draggable", "false");
  });
});
