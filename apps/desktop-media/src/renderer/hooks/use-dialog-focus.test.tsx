// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { useDialogFocus } from "./use-dialog-focus";

function Dialog({ open, name, autoFocusLast = false }: { open: boolean; name: string; autoFocusLast?: boolean }): ReactElement | null {
  const ref = useDialogFocus(open);
  if (!open) return null;
  return (
    <div ref={ref} role="dialog" aria-label={name} tabIndex={-1}>
      <button type="button">{`${name} first`}</button>
      <button type="button" autoFocus={autoFocusLast}>{`${name} last`}</button>
      <button type="button" disabled>{`${name} disabled`}</button>
    </div>
  );
}

function Page({ open, second = false, autoFocusLast }: { open: boolean; second?: boolean; autoFocusLast?: boolean }): ReactElement {
  return (
    <>
      <button type="button">Opener</button>
      <Dialog open={open} name="One" autoFocusLast={autoFocusLast} />
      <Dialog open={second} name="Two" />
    </>
  );
}

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

function pressTab(shiftKey = false): boolean {
  return fireEvent.keyDown(document.activeElement ?? document.body, { key: "Tab", shiftKey });
}

describe("useDialogFocus", () => {
  afterEach(cleanup);

  it("keeps Tab and Shift+Tab inside and skips disabled buttons", () => {
    render(<Page open />);
    expect(screen.getByRole("dialog", { name: "One" })).toHaveFocus();
    pressTab();
    expect(button("One first")).toHaveFocus();
    pressTab(true);
    expect(button("One last")).toHaveFocus();
    pressTab();
    expect(button("One first")).toHaveFocus();
  });

  it("brings the focus back inside when it was lost", () => {
    render(<Page open />);
    button("Opener").focus();
    pressTab();
    expect(button("One first")).toHaveFocus();
  });

  it("gives the focus back to the opener, also after autoFocus", () => {
    const { rerender } = render(<Page open={false} autoFocusLast />);
    button("Opener").focus();
    rerender(<Page open autoFocusLast />);
    expect(button("One last")).toHaveFocus();
    rerender(<Page open={false} autoFocusLast />);
    expect(button("Opener")).toHaveFocus();
  });

  it("lets only the top dialog handle Tab", () => {
    const { rerender } = render(<Page open />);
    button("One first").focus();
    rerender(<Page open second />);
    expect(screen.getByRole("dialog", { name: "Two" })).toHaveFocus();
    pressTab(true);
    expect(button("Two last")).toHaveFocus();
    rerender(<Page open />);
    expect(button("One first")).toHaveFocus();
  });

  it("sends other keys to the top dialog only, also when the key closes it", () => {
    const onKeyDown = vi.fn();
    function Layer({ name, children }: { name: string; children?: ReactElement | null }): ReactElement {
      const ref = useDialogFocus(true, (event) => onKeyDown(name, event.key));
      return (
        <div ref={ref} role="dialog" aria-label={name} tabIndex={-1}>
          {children}
        </div>
      );
    }
    const { rerender } = render(<Layer name="Lower" />);
    rerender(
      <>
        <Layer name="Lower" />
        <Layer name="Upper" />
      </>,
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onKeyDown.mock.calls).toEqual([["Upper", "Escape"]]);
  });

  it("does nothing while closed", () => {
    render(<Page open={false} />);
    button("Opener").focus();
    expect(pressTab()).toBe(true);
    expect(button("Opener")).toHaveFocus();
  });
});
