// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Search } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SummaryActionCard } from "./SummaryActionCard";

describe("SummaryActionCard", () => {
  afterEach(cleanup);
  const base = { icon: Search, title: "AI search index" };

  it("has no action row without actions", () => {
    const { container, rerender } = render(<SummaryActionCard {...base} status="done" statusLabel="Done" />);
    expect(container.querySelector("section")?.children).toHaveLength(1);
    rerender(<SummaryActionCard {...base} status="done" statusLabel="Done" onInfoClick={vi.fn()} />);
    expect(screen.getByRole("button", { name: "About AI search index" })).toBeVisible();
  });

  it("carries the status, or loading", () => {
    const { container, rerender } = render(<SummaryActionCard {...base} status="attention" statusLabel="Look" />);
    const card = container.querySelector("section");
    expect(card).toHaveAttribute("data-status", "attention");
    rerender(<SummaryActionCard {...base} status="attention" statusLabel="Look" loading />);
    expect(card).toHaveAttribute("data-status", "loading");
    expect(screen.queryByText("Look")).toBeNull();
  });

  it("shows the bar only once there is progress", () => {
    const { rerender } = render(
      <SummaryActionCard {...base} status="notStarted" statusLabel="Not started" progressPercent={0} />,
    );
    expect(screen.queryByRole("progressbar")).toBeNull();
    rerender(<SummaryActionCard {...base} status="inProgress" statusLabel="40%" progressPercent={40} />);
    expect(screen.getByRole("progressbar", { name: "AI search index progress" })).toHaveAttribute("aria-valuenow", "40");
  });
});
