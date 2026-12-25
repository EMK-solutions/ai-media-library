// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ProgressBar } from "./progress-bar";

describe("ProgressBar", () => {
  afterEach(cleanup);

  it.each([
    [-5, "0", "0%"],
    [0, "0", "0%"],
    [0.5, "0.5", "2%"],
    [50, "50", "50%"],
    [120, "100", "100%"],
  ])("shows %s", (percent, value, width) => {
    render(<ProgressBar percent={percent} label="Face detection" />);
    const bar = screen.getByRole("progressbar", { name: "Face detection" });
    expect(bar).toHaveAttribute("aria-valuenow", value);
    expect(bar.firstElementChild).toHaveStyle({ width });
    expect(bar.firstElementChild).toHaveClass("bg-highlight");
  });

  it("takes the color of the status", () => {
    render(<ProgressBar percent={100} label="Face detection" status="done" />);
    expect(screen.getByRole("progressbar").firstElementChild).toHaveClass("bg-success");
  });
});
