// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ProgressCardBody } from "./ProgressCardBody";

const base = { title: "Face detection", ariaLabel: "Face detection progress", statsText: "Processed: 4 / 10" };

describe("ProgressCardBody", () => {
  afterEach(cleanup);

  it("shows a blue bar while running", () => {
    render(<ProgressCardBody {...base} progressPercent={40} />);
    const bar = screen.getByRole("progressbar", { name: "Face detection progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "40");
    expect(bar.firstElementChild).toHaveClass("bg-highlight");
  });

  it.each([
    ["done", "bg-success"],
    ["attention", "bg-warning"],
    ["failed", "bg-[hsl(var(--destructive-text))]"],
  ] as const)("colors both bars for %s", (status, fill) => {
    render(<ProgressCardBody {...base} progressPercent={100} secondaryBarPercent={100} status={status} />);
    for (const bar of screen.getAllByRole("progressbar")) expect(bar.firstElementChild).toHaveClass(fill);
  });

  it("reads out an error", () => {
    render(<ProgressCardBody {...base} progressPercent={0} error="No memory" showProgress={false} />);
    expect(screen.getByRole("alert")).toHaveTextContent("No memory");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});
