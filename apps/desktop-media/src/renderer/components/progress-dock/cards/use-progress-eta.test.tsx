// @vitest-environment jsdom

import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";
import { useProgressEta } from "./use-progress-eta";

interface EtaProps {
  running: boolean;
  jobId: string;
  processed: number;
}

function renderEta(initialProps: EtaProps) {
  return renderHook((props: EtaProps) => useProgressEta({ ...props, total: 100 }), { initialProps });
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("useProgressEta", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows time left from the finished-file rate and counts it down", () => {
    const { result, rerender } = renderEta({ running: true, jobId: "a", processed: 0 });
    expect(result.current).toBeNull();

    advance(60_000);
    // 60 s for 25 files leaves 180 s for the other 75.
    rerender({ running: true, jobId: "a", processed: 25 });
    advance(1_000);
    expect(result.current).toBe("3min");

    advance(60_000);
    expect(result.current).toBe("2min");
  });

  it("drops the old text when the job changes or stops", () => {
    const { result, rerender } = renderEta({ running: true, jobId: "a", processed: 0 });
    advance(60_000);
    rerender({ running: true, jobId: "a", processed: 25 });
    advance(1_000);
    expect(result.current).toBe("3min");

    rerender({ running: true, jobId: "b", processed: 0 });
    expect(result.current).toBeNull();

    advance(60_000);
    rerender({ running: true, jobId: "b", processed: 50 });
    advance(1_000);
    expect(result.current).toBe("1min");

    rerender({ running: false, jobId: "b", processed: 50 });
    expect(result.current).toBeNull();
  });
});

describe("useProgressEta under a burst of progress events", () => {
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
    const useProgress = create<{ processed: number }>(() => ({ processed: 0 }));
    let renderedProcessed = -1;
    function Card(): ReactElement {
      const processed = useProgress((s) => s.processed);
      renderedProcessed = processed;
      return <>{useProgressEta({ running: true, jobId: "scan", processed, total: 500 })}</>;
    }
    root.render(<Card />);
    await vi.waitFor(() => expect(renderedProcessed).toBe(0));

    // One microtask turn per event: React commits each store write, but its scheduler task never
    // gets in between. IPC messages queued behind a busy renderer arrive the same way.
    for (let processed = 1; processed <= 200; processed += 1) {
      await new Promise<void>((resolve) => queueMicrotask(resolve));
      useProgress.setState({ processed });
      await new Promise<void>((resolve) => queueMicrotask(resolve));
      expect(renderedProcessed).toBe(processed);
    }
  });
});
