// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useHeaderTitleTooltip } from "./use-header-title-tooltip";

function Frame({ tooltip }: { tooltip: string }): React.JSX.Element {
  useHeaderTitleTooltip(tooltip);
  return (
    <main>
      <header>
        <h1>Photos</h1>
      </header>
    </main>
  );
}

describe("useHeaderTitleTooltip", () => {
  afterEach(cleanup);

  it("sets and changes the tooltip of the title", () => {
    const { rerender } = render(<Frame tooltip="/media/photos" />);
    const title = screen.getByRole("heading", { level: 1 });
    expect(title.getAttribute("title")).toBe("/media/photos");
    rerender(<Frame tooltip="/media/scans" />);
    expect(title.getAttribute("title")).toBe("/media/scans");
  });

  it("does not write again for the same text", () => {
    const { rerender } = render(<Frame tooltip="/media/photos" />);
    const write = vi.spyOn(screen.getByRole("heading", { level: 1 }), "setAttribute");
    rerender(<Frame tooltip="/media/photos" />);
    expect(write).not.toHaveBeenCalled();
  });
});
