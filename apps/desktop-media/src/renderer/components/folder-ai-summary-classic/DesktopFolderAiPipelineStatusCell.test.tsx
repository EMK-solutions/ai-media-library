// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PipelineStatusCell } from "./DesktopFolderAiPipelineStatusCell";

const partial = { doneCount: 4, failedCount: 0, totalImages: 10, label: "partial" as const };

describe("PipelineStatusCell", () => {
  afterEach(cleanup);

  it("shows an amber percent without a status icon", () => {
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

  it("uses an em dash when nothing is done", () => {
    render(
      <PipelineStatusCell
        pipeline={{ doneCount: 0, failedCount: 0, totalImages: 8, label: "not_done" }}
      />,
    );
    expect(screen.getByText("—")).toBeVisible();
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
  });
});
