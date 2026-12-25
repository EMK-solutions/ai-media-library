// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { StatusDot } from "./status-dot";

describe("StatusDot", () => {
  afterEach(cleanup);

  it("is filled in the color of the status", () => {
    const { container } = render(<StatusDot status="done" />);
    expect(container.firstElementChild).toHaveClass("bg-success");
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("is hollow when the work was not started", () => {
    const { container } = render(<StatusDot status="notStarted" />);
    expect(container.firstElementChild).toHaveClass("border-muted-foreground");
    expect(container.firstElementChild).not.toHaveClass("bg-muted-foreground");
  });

  it("is nothing without files", () => {
    const { container } = render(<StatusDot status="empty" />);
    expect(container).toBeEmptyDOMElement();
  });
});
