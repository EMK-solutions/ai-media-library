// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { RotateCw } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SummaryPipelineCard } from "./SummaryPipelineCard";

describe("SummaryPipelineCard", () => {
  afterEach(cleanup);

  it("renders rotation failures and counts them as processed in the card progress", () => {
    render(
      <SummaryPipelineCard
        icon={RotateCw}
        title="Wrongly rotated images"
        pipeline={{
          doneCount: 0,
          failedCount: 2,
          totalImages: 10,
          label: "partial",
          issueCount: 0,
        }}
        actionPipeline="rotation"
        onRunPipeline={vi.fn()}
        completedLabel="Analyzed"
        issueLabel="Wrongly rotated"
      />,
    );

    expect(screen.getByText("20%")).toBeVisible();
    expect(screen.getByText("To analyze")).toBeVisible();
    expect(screen.getByText("8")).toBeVisible();
    expect(screen.getByText("Failed")).toBeVisible();
    expect(screen.getByText("2")).toBeVisible();
    expect(screen.getByText("2 failed")).toHaveAttribute("data-failed-count");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20");
  });

  it("is done with a red count when some files failed, and failed only when all did", () => {
    const pipeline = { doneCount: 7, failedCount: 3, totalImages: 10, label: "done" as const };
    const { container, rerender } = render(<SummaryPipelineCard icon={RotateCw} title="Faces" pipeline={pipeline} />);
    const card = container.querySelector("section");
    expect(card).toHaveAttribute("data-status", "done");
    expect(screen.getByText("Done")).toHaveClass("text-success");
    expect(screen.getByText("3 failed")).toHaveClass("text-destructive");

    rerender(
      <SummaryPipelineCard icon={RotateCw} title="Faces" pipeline={{ ...pipeline, doneCount: 0, failedCount: 10 }} />,
    );
    expect(card).toHaveAttribute("data-status", "failed");
    expect(screen.getByText("All failed")).toHaveClass("text-destructive");
    expect(screen.queryByText("10 failed")).toBeNull();
  });

  it("shows a spinner instead of the play icon while the run action is pending", () => {
    const { container } = render(
      <SummaryPipelineCard
        icon={RotateCw}
        title="Wrongly rotated images"
        pipeline={{
          doneCount: 0,
          failedCount: 0,
          totalImages: 10,
          label: "not_done",
          issueCount: 0,
        }}
        actionPipeline="rotation"
        actionPending
        onRunPipeline={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Wrongly rotated images is running" })).toBeDisabled();
    expect(container.querySelector(".animate-spin")).not.toBeNull();
  });

  it("shows a details column without changing the card status or adding a status icon", () => {
    const { container } = render(
      <SummaryPipelineCard
        icon={RotateCw}
        title="Video speech to text"
        pipeline={{
          doneCount: 6,
          failedCount: 0,
          totalImages: 6,
          label: "done",
        }}
        detailColumn={{
          title: "Top languages",
          items: [{ label: "English", value: "4 (66%)" }],
        }}
        primaryColumnTitle="Analysis summary"
      />,
    );

    const column = screen.getByRole("group", { name: "Top languages" });
    expect(screen.getByRole("group", { name: "Analysis summary" })).toBeVisible();
    expect(column).toBeVisible();
    expect(screen.getByText("English")).toBeVisible();
    expect(screen.getByText("4 (66%)")).toBeVisible();
    expect(column.querySelector("svg")).toBeNull();
    expect(container.querySelector(".grid-cols-2")).not.toBeNull();
    expect(container.querySelector("section")).toHaveAttribute("data-status", "done");
  });
});
