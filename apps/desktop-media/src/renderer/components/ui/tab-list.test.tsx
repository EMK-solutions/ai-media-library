// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState, type ReactElement } from "react";
import { TabList, tabPanelProps } from "./tab-list";

const TABS = [
  { id: "people", label: "People" },
  { id: "groups", label: "Groups" },
] as const;

function Tabs(): ReactElement {
  const [activeId, setActiveId] = useState<(typeof TABS)[number]["id"]>("people");
  return (
    <>
      <TabList label="People views" tabs={TABS} activeId={activeId} onChange={setActiveId} panelId="panel" />
      <div {...tabPanelProps("panel", activeId)}>{activeId}</div>
    </>
  );
}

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

  it.each([
    ["ArrowRight", "Groups"],
    ["ArrowLeft", "Groups"],
    ["End", "Groups"],
    ["Home", "People"],
  ])("opens a tab with %s", (key, name) => {
    render(<Tabs />);
    screen.getByRole("tab", { name: "People" }).focus();
    fireEvent.keyDown(document.activeElement!, { key });
    const tab = screen.getByRole("tab", { name });
    expect(tab).toHaveFocus();
    expect(tab).toHaveAttribute("tabindex", "0");
    expect(screen.getAllByRole("tab").filter((element) => element.tabIndex === 0)).toHaveLength(1);
    expect(screen.getByRole("tabpanel", { name })).toHaveAttribute("id", tab.getAttribute("aria-controls"));
  });

  it("keeps the first tab reachable when none is active", () => {
    render(<TabList label="Views" tabs={TABS} activeId={"other" as "people"} onChange={vi.fn()} />);
    expect(screen.getByRole("tab", { name: "People" })).toHaveAttribute("tabindex", "0");
  });
});
