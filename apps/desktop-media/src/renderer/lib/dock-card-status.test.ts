import { describe, expect, it } from "vitest";
import { bundleWorkStatus, dockCardStatus } from "./dock-card-status";

describe("dockCardStatus", () => {
  it.each([
    ["running", { running: true, error: null, stoppedEarly: true }, "inProgress"],
    ["running after an earlier error", { running: true, error: "x", stoppedEarly: true }, "inProgress"],
    ["failed", { running: false, error: "No memory", stoppedEarly: true }, "failed"],
    ["stopped early", { running: false, error: null, stoppedEarly: true }, "attention"],
    ["finished", { running: false, error: null, stoppedEarly: false }, "done"],
  ] as const)("%s", (_name, card, expected) => {
    expect(dockCardStatus(card)).toBe(expected);
  });
});

describe("bundleWorkStatus", () => {
  it("uses red only for a failed job", () => {
    expect(bundleWorkStatus("failed")).toBe("failed");
    expect(bundleWorkStatus("partial")).toBe("attention");
    expect(bundleWorkStatus("cancelled")).toBe("attention");
    expect(bundleWorkStatus("succeeded")).toBe("done");
    expect(bundleWorkStatus("running")).toBe("inProgress");
  });
});
