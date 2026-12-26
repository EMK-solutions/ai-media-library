// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState, type ReactElement } from "react";
import { useMenuKeys } from "./use-menu-keys";

function Menu({ selected, allDisabled = false }: { selected?: string; allDisabled?: boolean }): ReactElement {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  useMenuKeys({ open, menuRef, triggerRef, onClose: () => setOpen(false) });
  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Trigger
      </button>
      <button type="button">Outside</button>
      {open ? (
        <div ref={menuRef} role="menu" aria-label="Menu">
          {["One", "Two", "Three"].map((name) => (
            <button
              key={name}
              type="button"
              role="menuitemradio"
              aria-checked={name === selected}
              disabled={allDisabled || name === "Two"}
            >
              {name}
            </button>
          ))}
          <button type="button" role="menuitem" disabled={allDisabled}>
            Four
          </button>
        </div>
      ) : null}
    </>
  );
}

function openMenu(props: Parameters<typeof Menu>[0] = {}): void {
  render(<Menu {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Trigger" }));
}

const focused = () => document.activeElement?.textContent;
const press = (key: string): boolean => fireEvent.keyDown(document.activeElement ?? document.body, { key });

describe("useMenuKeys", () => {
  afterEach(cleanup);

  it("focuses the selected item on open, else the first one", () => {
    openMenu({ selected: "Three" });
    expect(focused()).toBe("Three");
    cleanup();
    openMenu();
    expect(focused()).toBe("One");
  });

  it("focuses the menu when no item is enabled", () => {
    openMenu({ allDisabled: true });
    expect(screen.getByRole("menu")).toHaveFocus();
    press("ArrowDown");
    expect(screen.getByRole("menu")).toHaveFocus();
  });

  it("moves with the arrows, wraps around and skips disabled items", () => {
    openMenu();
    press("ArrowDown");
    expect(focused()).toBe("Three");
    press("ArrowDown");
    expect(focused()).toBe("Four");
    press("ArrowDown");
    expect(focused()).toBe("One");
    press("ArrowUp");
    expect(focused()).toBe("Four");
  });

  it("jumps with Home and End", () => {
    openMenu();
    press("End");
    expect(focused()).toBe("Four");
    press("Home");
    expect(focused()).toBe("One");
  });

  it("closes on Escape and focuses the trigger", () => {
    openMenu();
    press("Escape");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Trigger" })).toHaveFocus();
  });

  it("closes on Tab and lets the focus move on from the trigger", () => {
    openMenu();
    const notPrevented = press("Tab");
    expect(notPrevented).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Trigger" })).toHaveFocus();
  });

  it("closes on a press outside, but not inside or on the trigger", () => {
    openMenu();
    fireEvent.pointerDown(screen.getByRole("menu"));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Trigger" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
