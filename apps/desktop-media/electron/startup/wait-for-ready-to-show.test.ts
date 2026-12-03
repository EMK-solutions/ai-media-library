import { describe, expect, it } from "vitest";
import { waitForReadyToShow, type LaunchWindow } from "./wait-for-ready-to-show";

describe("waitForReadyToShow", () => {
  it("resolves when the window paints", async () => {
    let listener: (() => void) | undefined;
    const window: LaunchWindow = {
      show: () => undefined,
      once: (_event, next) => {
        listener = next;
      },
    };
    const pending = waitForReadyToShow(window, 1_000);
    listener?.();
    await pending;
  });

  it("resolves when the paint never arrives", async () => {
    const window: LaunchWindow = {
      show: () => undefined,
      once: () => undefined,
    };
    await waitForReadyToShow(window, 20);
  });
});
