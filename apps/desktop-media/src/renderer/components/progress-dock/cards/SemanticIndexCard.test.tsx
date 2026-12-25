// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { SemanticIndexEtaState } from "../../../hooks/use-eta-tracking";
import type { DesktopStore } from "../../../stores/desktop-store";
import { SemanticIndexCard } from "./SemanticIndexCard";

function renderCard(failed: number, completed: boolean): void {
  // Only these values are read.
  const eta = {
    semanticIndexItems: [{}],
    semanticIndexCounts: { failed, cancelled: 0 },
    semanticIndexProcessed: 10,
    semanticIndexTotal: 10,
    semanticIndexProgressPercent: 100,
    semanticIndexTimeLeftText: null,
  } as unknown as SemanticIndexEtaState;
  render(
    <SemanticIndexCard
      store={{} as DesktopStore}
      semanticIndexEta={eta}
      isSemanticIndexing={false}
      semanticIndexJobId={null}
      semanticIndexError="Top failures: 2x Corrupt file"
      semanticIndexCompleted={completed}
      semanticIndexCurrentFolderPath={null}
      semanticIndexPhase={null}
      onCancelSemanticIndex={vi.fn()}
    />,
  );
}

const fill = (): Element | null => screen.getByRole("progressbar").firstElementChild;

describe("SemanticIndexCard", () => {
  afterEach(cleanup);

  it("stays green when some files failed, and says why", () => {
    renderCard(2, true);
    expect(fill()).toHaveClass("bg-success");
    expect(screen.getByText("Failed: 2")).toHaveClass("text-destructive");
    expect(screen.getByText("Top failures: 2x Corrupt file")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is red when every file failed", () => {
    renderCard(10, true);
    expect(fill()).toHaveClass("bg-[hsl(var(--destructive-text))]");
  });

  it("is red when the job itself failed", () => {
    renderCard(0, false);
    expect(fill()).toHaveClass("bg-[hsl(var(--destructive-text))]");
    expect(screen.getByRole("alert")).toBeVisible();
  });
});
