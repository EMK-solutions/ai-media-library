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

  it("shows the count of a tab", () => {
    const counted = [tabs[0]!, { ...tabs[1]!, badgeCount: 3 }];
    render(<PhotoWithInfoPanel tabs={counted} imageUrl="https://example.com/x.jpg" />);
    expect(screen.getByRole("tab", { name: /^Face tags/ })).toHaveTextContent("3");
  });
});
