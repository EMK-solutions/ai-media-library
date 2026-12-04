// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DesktopStoreProvider } from "../stores/desktop-store";
import { useSummaryCardDetailLevel } from "./use-summary-card-detail-level";

function Probe(): ReactElement {
  const detail = useSummaryCardDetailLevel("folderScan");
  return (
    <div>
      <span data-testid="saved">{detail.savedLevel}</span>
      <span data-testid="visible">{detail.visibleLevel}</span>
      <button type="button" onClick={() => detail.setVisibleLevel(detail.visibleLevel === "details" ? "summary" : "details")}>
        Toggle
      </button>
      <button type="button" onClick={() => detail.saveLevel("details")}>
        Save details
      </button>
    </div>
  );
}

describe("useSummaryCardDetailLevel", () => {
  afterEach(cleanup);

  it("starts at summary and keeps a title toggle out of settings", () => {
    render(
      <DesktopStoreProvider>
        <Probe />
      </DesktopStoreProvider>,
    );
    expect(screen.getByTestId("saved")).toHaveTextContent("summary");
    expect(screen.getByTestId("visible")).toHaveTextContent("summary");
    fireEvent.click(screen.getByRole("button", { name: "Toggle" }));
    expect(screen.getByTestId("visible")).toHaveTextContent("details");
    expect(screen.getByTestId("saved")).toHaveTextContent("summary");
  });

  it("applies a saved details level to the visible level", () => {
    render(
      <DesktopStoreProvider>
        <Probe />
      </DesktopStoreProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(screen.getByTestId("saved")).toHaveTextContent("details");
    expect(screen.getByTestId("visible")).toHaveTextContent("details");
  });
});
