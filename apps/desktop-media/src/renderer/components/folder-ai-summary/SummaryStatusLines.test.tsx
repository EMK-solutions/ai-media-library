// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SummaryStatusLines } from "./SummaryStatusLines";

describe("SummaryStatusLines", () => {
  afterEach(cleanup);

  it("shows failed count and excludes failures from the to-analyze remainder", () => {
    render(
      <SummaryStatusLines
        pipeline={{
          doneCount: 3,
          failedCount: 2,
          totalImages: 10,
          label: "partial",
        }}
        status="inProgress"
      />,
    );

    expect(screen.getByText("To analyze")).toBeVisible();
    expect(screen.getByText("5")).toBeVisible();
    expect(screen.getByText("Failed")).toBeVisible();
    expect(screen.getByText("2")).toHaveClass("text-destructive");
    expect(screen.getByText("Analyzed").nextElementSibling).toHaveTextContent("3");
  });

  it("shows only what is left when nothing was analyzed, without a warning color", () => {
    render(
      <SummaryStatusLines
        pipeline={{ doneCount: 0, failedCount: 0, totalImages: 10, label: "not_done" }}
        status="notStarted"
      />,
    );
    expect(screen.getByText("10")).toHaveClass("text-foreground");
    expect(screen.queryByText("Analyzed")).toBeNull();
  });

  it("hides to-analyze line when no items remain", () => {
    render(
      <SummaryStatusLines
        pipeline={{
          doneCount: 8,
          failedCount: 2,
          totalImages: 10,
          label: "partial",
        }}
        status="done"
      />,
    );

    expect(screen.queryByText("To analyze")).toBeNull();
    expect(screen.getByText("Failed")).toBeVisible();
  });

  it("places items before the failed line", () => {
    render(
      <SummaryStatusLines
        pipeline={{
          doneCount: 3,
          failedCount: 2,
          totalImages: 10,
          label: "partial",
        }}
        status="inProgress"
        itemsBeforeFailed={[{ label: "Missing from search", value: "8" }]}
        extraItems={[{ label: "With voice", value: "3" }]}
      />,
    );

    const text = document.body.textContent ?? "";
    expect(text.indexOf("Missing from search")).toBeLessThan(text.indexOf("Failed"));
    expect(text.indexOf("Failed")).toBeLessThan(text.indexOf("With voice"));
  });
});
