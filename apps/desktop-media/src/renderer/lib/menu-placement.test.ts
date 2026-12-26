import { describe, expect, it } from "vitest";
import { placeMenuAtTrigger } from "./menu-placement";

const viewport = { width: 1000, height: 700 };
const place = (top: number, left = 100, size = viewport) =>
  placeMenuAtTrigger({ trigger: { top, bottom: top + 30, left }, viewport: size, menuWidth: 288 });

describe("placeMenuAtTrigger", () => {
  it("opens below a button in the top row", () => {
    expect(place(10)).toEqual({ left: 100, top: 44, maxHeight: 648 });
  });

  it("opens above a button in the bottom row", () => {
    expect(place(660)).toEqual({ left: 100, bottom: 44, maxHeight: 648 });
  });

  it("prefers below in the middle", () => {
    expect(place(335)).toEqual({ left: 100, top: 369, maxHeight: 323 });
  });

  it("stays inside the right and the left edge", () => {
    expect(place(10, 950).left).toBe(704);
    expect(place(10, 2).left).toBe(8);
  });

  it("limits the height in a low window", () => {
    expect(place(60, 100, { width: 1000, height: 100 })).toEqual({ left: 100, bottom: 44, maxHeight: 48 });
    expect(place(0, 100, { width: 1000, height: 30 }).maxHeight).toBe(0);
  });
});
