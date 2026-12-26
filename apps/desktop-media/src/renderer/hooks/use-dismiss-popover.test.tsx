// @vitest-environment jsdom

import { useRef, useState, type ReactElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDialogFocus } from "./use-dialog-focus";
import { useDismissPopover } from "./use-dismiss-popover";

function Popover({ onClose }: { onClose?: () => void }): ReactElement {
  const [open, setOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useDismissPopover({ open, wrapRef, onClose: onClose ?? (() => setOpen(false)) });
  return (
    <>
      <div ref={wrapRef}>
        <button type="button" onClick={() => setOpen((value) => !value)}>
          Filters
        </button>
        {open ? (
          <div data-testid="popover">
            <button type="button" onClick={() => setListOpen((value) => !value)}>
              People
            </button>
            {listOpen ? <ul role="listbox" /> : null}
          </div>
        ) : null}
      </div>
      <button type="button">Outside</button>
    </>
  );
}

function Dialog(): ReactElement {
  const dialogRef = useDialogFocus(true);
  return <div ref={dialogRef} role="dialog" tabIndex={-1} />;
}

const button = (name: string): HTMLElement => screen.getByRole("button", { name });
const popover = (): HTMLElement | null => screen.queryByTestId("popover");
/** `false` when the event was prevented. */
const escape = (): boolean => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

function openPopover(): void {
  fireEvent.click(button("Filters"));
}

describe("useDismissPopover", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("closes on a press outside, and not on one inside", () => {
    render(<Popover />);
    openPopover();
    fireEvent.mouseDown(button("People"));
    expect(popover()).not.toBeNull();
    fireEvent.mouseDown(button("Outside"));
    expect(popover()).toBeNull();
  });

  it("leaves a press on its own button to the button", () => {
    render(<Popover />);
    openPopover();
    fireEvent.mouseDown(button("Filters"));
    expect(popover()).not.toBeNull();
    fireEvent.click(button("Filters"));
    expect(popover()).toBeNull();
  });

  it("closes on Escape, focuses its button, and keeps the key from the listeners below", () => {
    const below = vi.fn();
    window.addEventListener("keydown", below);
    render(<Popover />);
    openPopover();
    button("People").focus();
    expect(escape()).toBe(false);
    expect(popover()).toBeNull();
    expect(document.activeElement).toBe(button("Filters"));
    expect(below).not.toHaveBeenCalled();
    window.removeEventListener("keydown", below);
  });

  it("leaves the first Escape to an open list box, and closes on the second", () => {
    const below = vi.fn();
    window.addEventListener("keydown", below);
    render(<Popover />);
    openPopover();
    fireEvent.click(button("People"));
    expect(escape()).toBe(false);
    expect(popover()).not.toBeNull();
    // The list box closes itself with its own listener.
    expect(below).toHaveBeenCalledOnce();
    fireEvent.click(button("People"));
    escape();
    expect(popover()).toBeNull();
    window.removeEventListener("keydown", below);
  });

  it("leaves Escape alone while its button is not on the page", () => {
    const below = vi.fn();
    const onClose = vi.fn();
    const Unmounted = (): null => {
      useDismissPopover({ open: true, wrapRef: useRef<HTMLDivElement | null>(null), onClose });
      return null;
    };
    window.addEventListener("keydown", below);
    render(<Unmounted />);
    expect(escape()).toBe(true);
    expect(below).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    window.removeEventListener("keydown", below);
  });

  it("does nothing on Escape while a dialog is open", () => {
    render(
      <>
        <Popover />
        <Dialog />
      </>,
    );
    openPopover();
    escape();
    expect(popover()).not.toBeNull();
  });

  it("ignores other keys", () => {
    render(<Popover />);
    openPopover();
    expect(fireEvent.keyDown(document.body, { key: "a" })).toBe(true);
    expect(popover()).not.toBeNull();
  });

  it("binds nothing while it is closed", () => {
    const add = vi.spyOn(window, "addEventListener");
    render(<Popover />);
    expect(add.mock.calls.filter(([type]) => type === "mousedown" || type === "keydown")).toEqual([]);
    expect(escape()).toBe(true);
  });

  it("uses the latest onClose without binding again", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Popover onClose={first} />);
    openPopover();
    const add = vi.spyOn(window, "addEventListener");
    rerender(<Popover onClose={second} />);
    fireEvent.mouseDown(button("Outside"));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
    expect(add).not.toHaveBeenCalled();
  });
});
