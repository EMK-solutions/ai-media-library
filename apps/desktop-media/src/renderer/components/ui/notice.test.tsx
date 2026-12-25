// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Notice } from "./notice";

describe("Notice", () => {
  afterEach(cleanup);

  it("is an alert when something failed", () => {
    render(<Notice tone="failed">Could not load</Notice>);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load");
  });

  it("is no alert when something needs attention", () => {
    render(
      <Notice tone="attention" action={<button type="button">Retry</button>}>
        Outdated
      </Notice>,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("Outdated")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
