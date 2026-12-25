import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const VIEWER_DIR = path.resolve(__dirname, "../../../../../packages/media-viewer/src");
const read = (name: string): string => readFileSync(path.join(VIEWER_DIR, name), "utf8");

/** The TV page shows the viewer without the app's variables and without Tailwind. */
describe("viewer colors on the TV page", () => {
  it("keeps Tailwind out of swiper-viewer.css", () => {
    expect(read("swiper-viewer.css")).not.toMatch(/@(apply|import|theme|layer|utility)/);
  });

  it.each(["swiper-viewer.css", "swiper-viewer.tsx", "viewer-styles.ts"])(
    "gives every variable of %s a fallback",
    (name) => {
      const uses = read(name).match(/var\(--[\w-]+./g) ?? [];
      expect(uses.length).toBeGreaterThan(0);
      expect(uses.filter((use) => !use.endsWith(","))).toEqual([]);
    },
  );
});
