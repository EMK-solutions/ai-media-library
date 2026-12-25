import { describe, expect, it } from "vitest";
import { dataTableRowClass } from "./data-table";

describe("dataTableRowClass", () => {
  it("has a hover color only when the row is not selected", () => {
    expect(dataTableRowClass()).toBe("hover:bg-accent");
    expect(dataTableRowClass({ selected: true })).toBe("bg-tint");
  });
});
