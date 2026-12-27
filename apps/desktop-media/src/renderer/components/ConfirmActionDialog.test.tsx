// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

function dialog(open: boolean, props: { tone?: "default" | "destructive"; onHelp?: () => void } = {}): ReactElement {
  return (
    <ConfirmActionDialog open={open} title="Delete album?" confirmLabel="Delete" isBusy={false} onConfirm={vi.fn()} onCancel={vi.fn()} {...props}>
      <p>The photos stay in their folders.</p>
    </ConfirmActionDialog>
  );
}

describe("ConfirmActionDialog", () => {
  afterEach(cleanup);

  it("is a modal dialog named by its title, with the focus on Cancel", () => {
    render(dialog(true));
    expect(screen.getByRole("dialog", { name: "Delete album?" })).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });

  it("keeps Tab between its buttons", () => {
    render(dialog(true));
    const confirm = screen.getByRole("button", { name: "Delete" });
    confirm.focus();
    fireEvent.keyDown(confirm, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });

  it("gives the focus back to the button that opened it", () => {
    const opener = <button type="button">Open</button>;
    const { rerender } = render(<>{opener}{dialog(false)}</>);
    screen.getByRole("button", { name: "Open" }).focus();
    rerender(<>{opener}{dialog(true)}</>);
    rerender(<>{opener}{dialog(false)}</>);
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("focuses Cancel again when work that lost the focus ends", () => {
    const busy = (isBusy: boolean): ReactElement => (
      <ConfirmActionDialog open title="Open?" confirmLabel="Open" isBusy={isBusy} onConfirm={vi.fn()} onCancel={vi.fn()}>
        <p>The app restarts.</p>
      </ConfirmActionDialog>
    );
    const { rerender } = render(busy(false));
    screen.getByRole("button", { name: "Open" }).focus();
    rerender(busy(true));
    // A browser takes the focus from a disabled button, jsdom does not.
    const elsewhere = document.body.appendChild(document.createElement("input"));
    elsewhere.focus();
    elsewhere.remove();
    expect(document.body).toHaveFocus();
    rerender(busy(false));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });

  it("closes with Escape, which reaches nothing below the dialog", () => {
    const onCancel = vi.fn();
    const onEscape = vi.fn();
    const below = vi.fn();
    window.addEventListener("keydown", below);
    const question = (isBusy: boolean, more: { onEscape?: () => void } = {}): ReactElement => (
      <ConfirmActionDialog open title="Stop?" confirmLabel="Stop" isBusy={isBusy} onConfirm={vi.fn()} onCancel={onCancel} {...more}>
        <p>It runs.</p>
      </ConfirmActionDialog>
    );
    const { rerender } = render(question(true));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
    rerender(question(false));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onCancel).toHaveBeenCalledOnce();
    rerender(question(false, { onEscape }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onEscape).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(below).not.toHaveBeenCalled();
    window.removeEventListener("keydown", below);
  });

  it("uses red only for a destructive question", () => {
    const { rerender } = render(dialog(true));
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("text-destructive");
    rerender(dialog(true, { tone: "default" }));
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("bg-primary");
  });

  it("shows the help button only when there is help", () => {
    const onHelp = vi.fn();
    const { rerender } = render(dialog(true));
    expect(screen.queryByRole("button", { name: "Help" })).toBeNull();
    rerender(dialog(true, { onHelp }));
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    expect(onHelp).toHaveBeenCalledOnce();
  });
});
