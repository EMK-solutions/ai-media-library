// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PipelineStatusCell } from "./DesktopFolderAiPipelineStatusCell";

const partial = { doneCount: 4, failedCount: 0, totalImages: 10, label: "partial" as const };

describe("PipelineStatusCell", () => {
  afterEach(cleanup);

  it("shows a percent without a status icon", () => {
    const { container } = render(<PipelineStatusCell pipeline={partial} />);
    expect(screen.getByText("40%")).toBeVisible();
    expect(screen.getByText("(4)")).toBeVisible();
    expect(container.querySelector("svg")).toBeNull();
  });

  it("hides the count after the percent when asked", () => {
    render(<PipelineStatusCell pipeline={partial} hideProcessedCount />);
    expect(screen.getByText("40%")).toBeVisible();
    expect(screen.queryByText("(4)")).not.toBeInTheDocument();
  });

  it("says when nothing was started, and shows an em dash when there are no files", () => {
    const { rerender } = render(
      <PipelineStatusCell pipeline={{ doneCount: 0, failedCount: 0, totalImages: 8, label: "not_done" }} />,
    );
    expect(screen.getByText("Not started")).toHaveClass("text-muted-foreground");

    rerender(<PipelineStatusCell pipeline={{ doneCount: 0, failedCount: 0, totalImages: 0, label: "empty" }} />);
    expect(screen.getByText("—")).toBeVisible();
  });

  it("is done with a red count beside it when only some files failed", () => {
    render(<PipelineStatusCell pipeline={{ doneCount: 8, failedCount: 2, totalImages: 10, label: "done" }} />);
    expect(screen.getByText("Done")).toHaveClass("text-success");
    expect(screen.getByText("2 failed")).toHaveClass("text-destructive");
    expect(screen.getByText("2 failed")).toHaveAttribute("data-failed-count");
  });

  it("opens the failed files from the red count", () => {
    const onOpen = vi.fn();
    render(
      <PipelineStatusCell
        pipeline={{ doneCount: 8, failedCount: 2, totalImages: 10, label: "done" }}
        onOpenFailedList={onOpen}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open failed files list: 2" }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it.each([
    [0, 0, "Not started"],
    [4, 0, "In progress"],
    [8, 2, "Done"],
    [0, 10, "All failed"],
  ])("has the visible word in the tooltip for %s done and %s failed", (doneCount, failedCount, word) => {
    render(<PipelineStatusCell pipeline={{ doneCount, failedCount, totalImages: 10, label: "partial" }} />);
    expect(screen.getByTitle(word)).toBeVisible();
  });

  it("says when every file failed", () => {
    render(<PipelineStatusCell pipeline={{ doneCount: 0, failedCount: 2, totalImages: 2, label: "not_done" }} />);
    expect(screen.getByText("All failed")).toHaveClass("text-destructive");
  });
});
