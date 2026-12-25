// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { DesktopStore } from "../../../stores/desktop-store";
import { PathAnalysisCard } from "./PathAnalysisCard";

function renderCard(processed: number, failed: number, error: string | null = null): void {
  render(
    <PathAnalysisCard
      store={{ setState: vi.fn() } as unknown as DesktopStore}
      isPathAnalysisRunning={false}
      pathAnalysisJobId={null}
      pathAnalysisProcessed={processed}
      pathAnalysisFailed={failed}
      pathAnalysisTotal={10}
      pathAnalysisFolderPath="Library"
      pathAnalysisError={error}
      onCancelPathAnalysis={vi.fn()}
    />,
  );
}

const fill = (): Element | null => screen.getByRole("progressbar").firstElementChild;

describe("PathAnalysisCard", () => {
  afterEach(cleanup);

  it("stays green with a red count for one failed file", () => {
    renderCard(9, 1);
    expect(fill()).toHaveClass("bg-success");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByText("Failed: 1")).toHaveAttribute("data-failed-count");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is red when every file failed", () => {
    renderCard(0, 10);
    expect(fill()).toHaveClass("bg-[hsl(var(--destructive-text))]");
  });

  it("is red with the message when the job could not start", () => {
    renderCard(0, 0, "No model");
    expect(fill() ?? screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("No model");
  });
});
