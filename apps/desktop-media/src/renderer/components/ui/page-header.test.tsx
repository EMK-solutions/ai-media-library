// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PageHeader } from "./page-header";

describe("PageHeader", () => {
  afterEach(cleanup);

  it("is a level 1 heading by default, with description and actions", () => {
    render(<PageHeader title="People" description="Everyone you tagged" actions={<button type="button">Add</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "People" })).toBeInTheDocument();
    expect(screen.getByText("Everyone you tagged")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });

  it("keeps the control beside the title out of the heading", () => {
    render(<PageHeader title="People" titleAccessory={<button type="button">Help</button>} />);
    expect(screen.getByRole("heading", { name: "People" })).not.toContainElement(
      screen.getByRole("button", { name: "Help" }),
    );
  });

  it("can be a level 2 heading", () => {
    render(<PageHeader title="Similar images" level={2} />);
    expect(screen.getByRole("heading", { level: 2, name: "Similar images" })).toBeInTheDocument();
  });
});
