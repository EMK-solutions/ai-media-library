// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { buttonClass } from "./button-class";
import { HelpButton } from "./help-button";

afterEach(cleanup);

it("is small beside a heading, and as large as its neighbours with the size icon", () => {
  const { rerender } = render(<HelpButton label="Help" onClick={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Help" })).toHaveClass(buttonClass({ variant: "ghost", size: "iconSm" }));
  rerender(<HelpButton label="Help" size="icon" onClick={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Help" })).toHaveClass(buttonClass({ variant: "ghost", size: "icon" }));
});
