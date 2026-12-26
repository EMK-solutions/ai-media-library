// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { RunningWorkItem } from "../../shared/library-profile-ipc";
import { RunningWorkList } from "./RunningWorkList";

function show(...labels: string[]): void {
  const items = labels.map((label, index): RunningWorkItem => ({ id: `${index}`, kind: "job", label, state: "running" }));
  render(<RunningWorkList items={items} />);
}

const shownLabels = (): Array<string | null> => screen.getAllByRole("listitem").map((entry) => entry.textContent);

describe("RunningWorkList", () => {
  afterEach(cleanup);

  it("shows equal labels once, in the order of the work", () => {
    show("Scan folder metadata", "Detect faces", "Scan folder metadata");
    expect(shownLabels()).toEqual(["Scan folder metadata", "Detect faces"]);
  });

  it("counts the rest by label", () => {
    show("A", "A", "B", "C", "D", "E", "F", "F", "G");
    expect(shownLabels()).toEqual(["A", "B", "C", "D", "E"]);
    expect(screen.getByText("and 2 more")).toBeInTheDocument();
  });

  it("says nothing about a rest when five labels cover all work", () => {
    show("A", "B", "C", "D", "E", "E", "A");
    expect(shownLabels()).toHaveLength(5);
    expect(screen.queryByText(/more$/)).toBeNull();
  });
});
