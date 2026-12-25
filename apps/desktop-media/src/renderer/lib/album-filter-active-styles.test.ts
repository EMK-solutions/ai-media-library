import { describe, expect, it } from "vitest";
import { albumFilterActiveInputClasses } from "./album-filter-active-styles";

describe("albumFilterActiveStyles", () => {
  it("exports non-empty amber-related class strings for filter emphasis", () => {
    expect(albumFilterActiveInputClasses.length).toBeGreaterThan(10);
    expect(albumFilterActiveInputClasses).toContain("amber");
  });
});
