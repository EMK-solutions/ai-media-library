import { describe, expect, it } from "vitest";
import { photoPendingTintToSquareClass } from "./photo-pending-folder-tint";

describe("photoPendingTintToSquareClass (sidebar folder icon tint)", () => {
  it("maps red / amber / green to Tailwind classes (photo-analysis-waiting rollup)", () => {
    expect(photoPendingTintToSquareClass("red")).toBe("text-destructive");
    expect(photoPendingTintToSquareClass("amber")).toBe("text-warning");
    expect(photoPendingTintToSquareClass("green")).toBe("text-success");
  });
});
