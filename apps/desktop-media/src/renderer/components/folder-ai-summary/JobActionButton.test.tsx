// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JobActionButton, jobActionState } from "./JobActionButton";

describe("JobActionButton", () => {
  afterEach(cleanup);

  it("shows a word for each state and keeps its name", () => {
    const props = { ariaLabel: "Run Faces", title: "Run", onClick: vi.fn() };
    const { rerender } = render(<JobActionButton {...props} state="idle" />);
    const button = screen.getByRole("button", { name: "Run Faces" });
    expect(button).toHaveTextContent("Run");
    expect(button).not.toHaveAttribute("aria-haspopup");
    rerender(<JobActionButton {...props} state="queued" />);
    expect(button).toHaveTextContent("Queued");
    rerender(<JobActionButton {...props} state="running" />);
    expect(button).toHaveTextContent("Running");
  });

  it("does not click while disabled", () => {
    const onClick = vi.fn();
    render(<JobActionButton ariaLabel="Run Faces" title="Run" state="idle" disabled onClick={onClick} />);
    fireEvent.click(screen.getByRole("button"));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("tells screen readers about its menu", () => {
    const props = { ariaLabel: "Run Faces", title: "Run", state: "idle" as const, onClick: vi.fn() };
    const { rerender } = render(<JobActionButton {...props} menuOpen={false} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-haspopup", "menu");
    expect(screen.getByRole("button")).toHaveAttribute("aria-expanded", "false");
    rerender(<JobActionButton {...props} menuOpen />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-expanded", "true");
  });
});

describe("jobActionState", () => {
  it("prefers running over queued", () => {
    expect(jobActionState({ pending: true, queued: true })).toBe("running");
    expect(jobActionState({ pending: false, queued: true })).toBe("queued");
    expect(jobActionState({ pending: false, queued: false })).toBe("idle");
  });
});
