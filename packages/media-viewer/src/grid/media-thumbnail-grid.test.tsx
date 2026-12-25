// @vitest-environment jsdom

import { useSyncExternalStore, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MediaThumbnailGridItem } from "../types";
import { MediaThumbnailGrid } from "./media-thumbnail-grid";

/** A new array with new objects on every call, as the desktop folder view passes it. */
function buildItems(): MediaThumbnailGridItem[] {
  return ["a", "b"].map((id) => ({ id, title: id, imageUrl: `${id}.jpg` }));
}

const noop = (): void => undefined;

describe("MediaThumbnailGrid drag visuals", () => {
  afterEach(cleanup);

  it("clears the drag preview when the items change during a drag", () => {
    const grid = (): ReactElement => (
      <MediaThumbnailGrid items={buildItems()} onItemClick={noop} dragReorder={{ onMove: noop }} />
    );
    const { container, rerender } = render(grid());
    const card = container.querySelector('[draggable="true"]');
    if (!card) throw new Error("draggable card not found");
    const cell = card.parentElement;
    if (!cell) throw new Error("grid cell not found");
    const preview = (): Element | null => container.querySelector('[style*="z-index: 10001"]');

    const event = createEvent.dragStart(card);
    Object.defineProperty(event, "dataTransfer", {
      value: { setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: "" },
    });
    fireEvent(card, event);
    expect(preview()).not.toBeNull();

    rerender(grid());
    expect(preview()).toBeNull();
    expect(screen.getAllByRole("img")).toHaveLength(2);
  });
});

describe("MediaThumbnailGrid under a burst of parent updates", () => {
  let root: Root;
  let previousActEnvironment: unknown;
  const globals = globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown };

  beforeEach(() => {
    // act() would flush every update between events and hide the burst.
    previousActEnvironment = globals.IS_REACT_ACT_ENVIRONMENT;
    globals.IS_REACT_ACT_ENVIRONMENT = false;
    root = createRoot(document.createElement("div"));
  });

  afterEach(() => {
    root.unmount();
    globals.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
  });

  it("survives more than 50 store updates before React's scheduler runs", async () => {
    let value = 0;
    let rendered = -1;
    const listeners = new Set<() => void>();
    const subscribe = (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    function Parent(): ReactElement {
      rendered = useSyncExternalStore(subscribe, () => value);
      return <MediaThumbnailGrid items={buildItems()} onItemClick={noop} />;
    }
    root.render(<Parent />);
    await vi.waitFor(() => expect(listeners.size).toBe(1));

    // One microtask turn per event: React commits each store write, but its scheduler task never
    // gets in between. IPC messages queued behind a busy renderer arrive the same way.
    for (let next = 1; next <= 200; next += 1) {
      value = next;
      listeners.forEach((listener) => listener());
      await new Promise<void>((resolve) => queueMicrotask(resolve));
      expect(rendered).toBe(next);
    }
  });
});
