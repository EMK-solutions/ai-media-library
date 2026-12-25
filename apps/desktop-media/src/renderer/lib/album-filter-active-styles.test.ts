import { describe, expect, it } from "vitest";
import { albumFilterActiveInputClasses } from "./album-filter-active-styles";

describe("albumFilterActiveStyles", () => {
  it("marks a filter with a value like a selection", () => {
    expect(albumFilterActiveInputClasses).toBe("border-primary bg-tint");
  });
});
