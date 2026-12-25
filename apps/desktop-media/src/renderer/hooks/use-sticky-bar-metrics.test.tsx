// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { useRef, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStickyBarMetrics } from "./use-sticky-bar-metrics";

let notify: () => void = () => undefined;
const observed: Element[] = [];

class FakeResizeObserver {
  constructor(callback: () => void) {
    notify = callback;
  }
  observe(element: Element): void {
    observed.push(element);
  }
  disconnect(): void {
    observed.length = 0;
  }
}

let renders = 0;

function Page(): ReactElement {
  const barRef = useRef<HTMLDivElement>(null);
  const { barHeightPx, paneWidthPx } = useStickyBarMetrics(barRef);
  renders += 1;
  return (
    <div ref={barRef} data-testid="bar">
      {`${barHeightPx} ${paneWidthPx}`}
    </div>
  );
}

describe("useStickyBarMetrics", () => {
  let height = 90.4;
  let width = 700;

  beforeEach(() => {
    height = 90.4;
    width = 700;
    renders = 0;
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, 10, height));
    vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(() => width);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("measures the bar and the page around it, and follows a resize", () => {
    render(
      <div data-scroll-pane="">
        <Page />
      </div>,
    );
    expect(screen.getByTestId("bar")).toHaveTextContent("91 700");
    expect(observed).toHaveLength(2);
    width = 500;
    act(() => notify());
    expect(screen.getByTestId("bar")).toHaveTextContent("91 500");
  });

  it("does not render again when nothing changed", () => {
    const { rerender } = render(<Page />);
    act(() => notify());
    const settled = renders;
    for (let index = 0; index < 100; index += 1) act(() => notify());
    expect(renders).toBe(settled);
    for (let index = 0; index < 20; index += 1) rerender(<Page />);
    expect(renders).toBe(settled + 20);
  });

  it("has no page width without a scrolling page", () => {
    render(<Page />);
    expect(screen.getByTestId("bar")).toHaveTextContent("91 null");
  });
});
