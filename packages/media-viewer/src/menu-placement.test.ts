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

  describe("with the height of the menu", () => {
    const placeMenu = (top: number, menuHeight: number, openUpwards?: boolean) =>
      placeMenuAtTrigger({
        trigger: { top, bottom: top + 30, left: 100 },
        viewport,
        menuWidth: 288,
        menuHeight,
        openUpwards,
      });

    it("opens below in the lower half while it fits there", () => {
      expect(placeMenu(400, 258)).toEqual({ left: 100, top: 434, maxHeight: 258 });
    });

    it("opens above when it does not fit below and there is more room above", () => {
      expect(placeMenu(400, 259)).toEqual({ left: 100, bottom: 304, maxHeight: 388 });
    });

    it("takes the larger side with its height as the limit when it fits nowhere", () => {
      expect(placeMenu(300, 900)).toEqual({ left: 100, top: 334, maxHeight: 358 });
      expect(placeMenu(400, 900)).toEqual({ left: 100, bottom: 304, maxHeight: 388 });
    });

    it("keeps the direction of an open menu", () => {
      expect(placeMenu(600, 200, false)).toEqual({ left: 100, top: 634, maxHeight: 58 });
      expect(placeMenu(100, 200, true)).toEqual({ left: 100, bottom: 604, maxHeight: 88 });
    });
  });
});
