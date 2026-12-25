// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TabList } from "./tab-list";

const TABS = [
  { id: "people", label: "People" },
  { id: "groups", label: "Groups" },
] as const;

describe("TabList", () => {
  afterEach(cleanup);

  it("marks the active tab", () => {
    render(<TabList label="People views" tabs={TABS} activeId="groups" onChange={vi.fn()} />);
    expect(screen.getByRole("tablist", { name: "People views" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Groups" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Groups" })).toHaveClass("border-primary");
    expect(screen.getByRole("tab", { name: "People" })).toHaveAttribute("aria-selected", "false");
  });

  it("reports a click once", () => {
    const onChange = vi.fn();
    render(<TabList label="People views" tabs={TABS} activeId="people" onChange={onChange} />);
    fireEvent.click(screen.getByRole("tab", { name: "Groups" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("groups");
  });
});
