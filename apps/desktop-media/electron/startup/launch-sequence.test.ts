import { describe, expect, it, vi } from "vitest";
import type { DatabaseStartupProgressEvent } from "../../src/shared/database-startup";
import { runDesktopLaunch, type DesktopLaunchDeps } from "./launch-sequence";
import { waitForReadyToShow, type LaunchWindow } from "./wait-for-ready-to-show";

function sequentialNow(): () => number {
  let value = 0;
  return () => {
    value += 5;
    return value;
  };
}

function createDeps(
  overrides: Partial<DesktopLaunchDeps> = {},
): { deps: DesktopLaunchDeps; order: string[]; logs: string[] } {
  const order: string[] = [];
  const logs: string[] = [];
  const deps: DesktopLaunchDeps = {
    createMainWindow: () => {
      order.push("create");
      return {
        show: () => order.push("show"),
        once: () => undefined,
      };
    },
    registerIpcHandlers: () => order.push("ipc"),
    prepareRuntime: () => order.push("prepare"),
    installApplicationMenu: () => order.push("menu"),
    configureAutoUpdater: () => order.push("updater"),
    scheduleStartupUpdateCheck: () => order.push("updates"),
    initDatabase: async (onStage) => {
      order.push("db-start");
      await onStage("opening");
      order.push("db-after-open");
      await onStage("ready");
      order.push("db-end");
    },
    emitDatabaseProgress: (event: DatabaseStartupProgressEvent) => {
      order.push(`emit:${event.stage}:${event.label}`);
    },
    startBackgroundServices: () => {
      order.push("background");
      return Promise.resolve();
    },
    onActivate: () => order.push("activate-registered"),
    hasVisibleWindows: () => true,
    waitForWindow: async () => {
      order.push("wait");
    },
    yieldToEventLoop: async () => {
      order.push("yield");
    },
    log: (line) => logs.push(line),
    now: sequentialNow(),
    ...overrides,
  };
  return { deps, order, logs };
}

describe("runDesktopLaunch", () => {
  it("shows the window and yields before opening the database", async () => {
    const { deps, order, logs } = createDeps();
    await runDesktopLaunch(deps);

    expect(order.indexOf("show")).toBeGreaterThan(-1);
    expect(order.indexOf("show")).toBeLessThan(order.indexOf("db-start"));
    expect(order.indexOf("ipc")).toBeLessThan(order.indexOf("prepare"));
    expect(order.indexOf("prepare")).toBeLessThan(order.indexOf("wait"));
    expect(order.indexOf("emit:opening:Opening database…")).toBeLessThan(order.indexOf("db-after-open"));
    expect(order.indexOf("yield")).toBeLessThan(order.indexOf("db-start"));
    expect(order.indexOf("db-end")).toBeLessThan(order.indexOf("background"));
    expect(logs.map((line) => /stage=([a-z-]+)/.exec(line)?.[1])).toEqual([
      "window",
      "ipc",
      "open",
      "ready",
    ]);
  });

  it("keeps the shell up and skips background services when the database fails", async () => {
    const { deps, order, logs } = createDeps({
      initDatabase: async (onStage) => {
        await onStage("opening");
        throw new Error("disk full");
      },
    });
    await runDesktopLaunch(deps);

    expect(order).toContain("emit:failed:Could not open the database");
    expect(order).toContain("menu");
    expect(order).not.toContain("background");
    expect(logs.some((line) => line.includes("stage=failed") && line.includes("disk full"))).toBe(true);
  });

  it("opens a new window from activate only when none are visible", async () => {
    const created: LaunchWindow[] = [];
    let activate: (() => void) | undefined;
    let visible = true;
    const { deps } = createDeps({
      createMainWindow: () => {
        const window: LaunchWindow = { show: () => undefined, once: () => undefined };
        created.push(window);
        return window;
      },
      onActivate: (handler) => {
        activate = handler;
      },
      hasVisibleWindows: () => visible,
    });
    await runDesktopLaunch(deps);
    expect(created).toHaveLength(1);
    activate?.();
    expect(created).toHaveLength(1);
    visible = false;
    activate?.();
    expect(created).toHaveLength(2);
  });

  it("uses the ready-to-show signal before database init", async () => {
    const order: string[] = [];
    const { deps } = createDeps({
      createMainWindow: () => ({
        show: () => order.push("show"),
        once: (_event, listener) => {
          setTimeout(listener, 0);
        },
      }),
      waitForWindow: (window) => waitForReadyToShow(window, 1_000),
      yieldToEventLoop: async () => {
        order.push("yield");
      },
      initDatabase: async () => {
        order.push("db");
      },
    });
    await runDesktopLaunch(deps);
    expect(order.indexOf("show")).toBeLessThan(order.indexOf("db"));
  });
});

describe("runDesktopLaunch background errors", () => {
  it("logs a background failure without rejecting startup", async () => {
    const { deps, logs } = createDeps({
      startBackgroundServices: () => Promise.reject(new Error("ollama down")),
    });
    await runDesktopLaunch(deps);
    await vi.waitFor(() => {
      expect(logs.some((line) => line.includes("background services failed") && line.includes("ollama down"))).toBe(
        true,
      );
    });
  });
});
