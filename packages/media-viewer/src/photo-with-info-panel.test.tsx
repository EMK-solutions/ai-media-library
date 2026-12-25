// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PhotoWithInfoPanel } from "./photo-with-info-panel";

describe("PhotoWithInfoPanel", () => {
  afterEach(cleanup);

  const tabs = [
    { id: "info", label: "Info", content: <div>Info body</div> },
    { id: "tags", label: "Face tags", content: <div>Tags body</div> },
    { id: "metadata", label: "Metadata", content: <div>Meta body</div> },
  ];

  it("does not render close control when onClosePanel is omitted", () => {
    render(<PhotoWithInfoPanel tabs={tabs} imageUrl="https://example.com/x.jpg" />);
    expect(screen.queryByRole("button", { name: "Close info panel" })).not.toBeInTheDocument();
  });

  it("calls onClosePanel when close button is activated", () => {
    const onClosePanel = vi.fn();
    render(
      <PhotoWithInfoPanel tabs={tabs} imageUrl="https://example.com/x.jpg" onClosePanel={onClosePanel} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close info panel" }));
    expect(onClosePanel).toHaveBeenCalledTimes(1);
  });

  it("marks the open tab and reports a change", () => {
    const onTabChange = vi.fn();
    render(<PhotoWithInfoPanel tabs={tabs} imageUrl="https://example.com/x.jpg" onTabChange={onTabChange} />);
    expect(screen.getByRole("tab", { name: "Info" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: "Metadata" }));

    expect(onTabChange).toHaveBeenCalledExactlyOnceWith("metadata");
    expect(screen.getByRole("tab", { name: "Metadata" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Info" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("Meta body")).toBeInTheDocument();
  });

  it("moves between the tabs with the keyboard, and does not pass the key on", () => {
    const onWindowKeyDown = vi.fn();
    window.addEventListener("keydown", onWindowKeyDown);
    render(<PhotoWithInfoPanel tabs={tabs} imageUrl="https://example.com/x.jpg" />);
    const tab = (name: string): HTMLElement => screen.getByRole("tab", { name });
    const press = (key: string): void => {
      fireEvent.keyDown(document.activeElement!, { key });
    };
    tab("Info").focus();
    for (const [key, name] of [
      ["ArrowRight", "Face tags"],
      ["End", "Metadata"],
      ["ArrowRight", "Info"],
      ["ArrowLeft", "Metadata"],
      ["Home", "Info"],
    ] as const) {
      press(key);
      expect(tab(name)).toHaveFocus();
      expect(tab(name)).toHaveAttribute("aria-selected", "true");
      expect(tab(name)).toHaveAttribute("tabindex", "0");
    }
    expect(tab("Metadata")).toHaveAttribute("tabindex", "-1");
    expect(onWindowKeyDown).not.toHaveBeenCalled();
    press("Escape");
    expect(onWindowKeyDown).toHaveBeenCalledOnce();
    window.removeEventListener("keydown", onWindowKeyDown);
  });

  it("gives up the focus after a mouse click, but not after the keyboard", () => {
    render(<PhotoWithInfoPanel tabs={tabs} imageUrl="https://example.com/x.jpg" />);
    const tab = screen.getByRole("tab", { name: "Metadata" });
    tab.focus();
    fireEvent.click(tab, { detail: 0 });
    expect(tab).toHaveFocus();
    fireEvent.click(tab, { detail: 1 });
    expect(tab).not.toHaveFocus();
    expect(tab).toHaveAttribute("aria-selected", "true");
  });

  it("connects the open tab with its content", () => {
    render(<PhotoWithInfoPanel tabs={tabs} imageUrl="https://example.com/x.jpg" />);
    const panel = screen.getByRole("tabpanel", { name: "Info" });
    expect(panel).toHaveTextContent("Info body");
    expect(screen.getByRole("tab", { name: "Info" })).toHaveAttribute("aria-controls", panel.id);
  });

  it("shows the count of a tab", () => {
    const counted = [tabs[0]!, { ...tabs[1]!, badgeCount: 3 }];
    render(<PhotoWithInfoPanel tabs={counted} imageUrl="https://example.com/x.jpg" />);
    expect(screen.getByRole("tab", { name: /^Face tags/ })).toHaveTextContent("3");
  });
});
