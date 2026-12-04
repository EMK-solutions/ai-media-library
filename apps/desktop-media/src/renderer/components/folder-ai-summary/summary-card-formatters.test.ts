import { describe, expect, it } from "vitest";
import { combineSummaryTones } from "./summary-card-formatters";

describe("combineSummaryTones", () => {
  it("uses the only column that has a status", () => {
    expect(combineSummaryTones("green", "neutral", "balanced")).toBe("green");
    expect(combineSummaryTones("neutral", "red", "worst")).toBe("red");
    expect(combineSummaryTones("neutral", "neutral", "primary")).toBe("neutral");
  });

  it("lets the left column drive the card", () => {
    expect(combineSummaryTones("green", "red", "primary")).toBe("green");
    expect(combineSummaryTones("amber", "green", "primary")).toBe("amber");
  });

  it("uses the worse color, with red ahead of amber", () => {
    expect(combineSummaryTones("green", "green", "worst")).toBe("green");
    expect(combineSummaryTones("green", "amber", "worst")).toBe("amber");
    expect(combineSummaryTones("amber", "amber", "worst")).toBe("amber");
    expect(combineSummaryTones("green", "red", "worst")).toBe("red");
    expect(combineSummaryTones("red", "amber", "worst")).toBe("red");
  });

  it("stays green or red only when both columns agree, otherwise amber", () => {
    expect(combineSummaryTones("green", "green", "balanced")).toBe("green");
    expect(combineSummaryTones("red", "red", "balanced")).toBe("red");
    expect(combineSummaryTones("green", "amber", "balanced")).toBe("amber");
    expect(combineSummaryTones("amber", "amber", "balanced")).toBe("amber");
    expect(combineSummaryTones("red", "green", "balanced")).toBe("amber");
    expect(combineSummaryTones("red", "amber", "balanced")).toBe("amber");
  });
});
