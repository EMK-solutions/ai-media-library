import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\r\n/g, "\n");

const NOT_SHARED =
  'button:where(:not([data-sidebar], [data-panel-opener], [data-sidebar="header"] *, [data-panel-opener] *))';

/** How many blocks are open at this place. 0 means outside of every layer. */
function depthAt(index: number): number {
  const before = css.slice(0, index);
  return before.split("{").length - before.split("}").length;
}

describe("shared styles", () => {
  it("imports Tailwind, the theme, the animations and the panel, before any source", () => {
    const imports = [...css.matchAll(/@import ([^;]+);/g)];
    expect(imports.map((match) => match[1])).toEqual([
      '"tailwindcss" source(none)',
      '"@emk/ui-kit/theme.css"',
      '"@emk/ui-kit/motion.css"',
      '"@emk/app-nav/styles.css"',
    ]);
    const firstSource = css.indexOf("@source");
    expect(firstSource).toBeGreaterThan(0);
    expect(imports.at(-1)?.index).toBeLessThan(firstSource);
  });

  it("leaves dark mode and the shared tokens to the theme of the package", () => {
    expect(css).not.toContain("@custom-variant dark");
    const themes = [...css.matchAll(/@theme inline\s*\{([^}]*)\}/g)];
    expect(themes).toHaveLength(1);
    expect(themes[0][1]).toContain("--color-tint:");
    expect(css.split("@theme")).toHaveLength(2);
  });

  it("keeps the theme values outside of a layer, so that they win over the package", () => {
    const root = css.search(/:root\s*\{[^}]*--background:/);
    expect(root).toBeGreaterThan(0);
    expect(depthAt(root)).toBe(0);
  });

  it("does not hide the top bar of the frame", () => {
    expect(css).not.toContain("main > header");
  });

  it("leaves the controls of the shared panel out of the three button rules", () => {
    const selectors = [...css.matchAll(/^\s*(button\b[^{]*?)\s*\{/gm)].map((match) => match[1]);
    expect(selectors).toEqual([NOT_SHARED, `${NOT_SHARED}:hover:not(:disabled)`, `${NOT_SHARED}:disabled`]);
  });
});
