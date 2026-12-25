import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Rgb = [number, number, number];

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** The first `:root` is the block with the theme values. */
const rootBlock = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
const variables = new Map(
  [...rootBlock.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()] as const),
);

function rgbOf(name: string): Rgb {
  const value = variables.get(name);
  if (value === undefined) throw new Error(`--${name} has no value`);
  const reference = /^var\(--([\w-]+)\)$/.exec(value);
  if (reference) return rgbOf(reference[1]);
  const triple = /^([\d.]+) ([\d.]+)% ([\d.]+)%$/.exec(value);
  if (!triple) throw new Error(`--${name} is not an HSL triple: ${value}`);
  const [hue, saturation, lightness] = [Number(triple[1]), Number(triple[2]) / 100, Number(triple[3]) / 100];
  const amplitude = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number): number => {
    const k = (offset + hue / 30) % 12;
    return Math.round(255 * (lightness - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [channel(0), channel(8), channel(4)];
}

function mix(top: Rgb, bottom: Rgb, alpha: number): Rgb {
  return top.map((value, index) => value * alpha + bottom[index] * (1 - alpha)) as Rgb;
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const SURFACES = ["background", "sidebar-background", "card", "accent"];
const TEXTS = ["foreground", "muted-foreground", "highlight", "success", "warning", "destructive-text"];

describe("theme contrast", () => {
  it.each(TEXTS.flatMap((text) => SURFACES.map((surface) => [text, surface])))(
    "%s on %s is readable",
    (text, surface) => {
      expect(contrast(rgbOf(text), rgbOf(surface))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(TEXTS.flatMap((text) => ["background", "card"].map((surface) => [text, surface])))(
    "%s on the tint over %s is readable",
    (text, surface) => {
      const tint = mix(rgbOf("highlight"), rgbOf(surface), 0.14);
      expect(contrast(rgbOf(text), tint)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each([
    ["primary-foreground", "primary"],
    ["destructive-foreground", "destructive"],
    ["background", "highlight"],
  ])("%s on the fill %s is readable", (text, fill) => {
    expect(contrast(rgbOf(text), rgbOf(fill))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["input", "ring"].flatMap((edge) => SURFACES.map((surface) => [edge, surface])))(
    "%s on %s is visible",
    (edge, surface) => {
      expect(contrast(rgbOf(edge), rgbOf(surface))).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(["highlight", "success", "warning", "destructive-text"])("%s is visible on the progress track", (fill) => {
    expect(contrast(rgbOf(fill), rgbOf("border"))).toBeGreaterThanOrEqual(3);
  });

  it("has a value for every variable in use, except the charts", () => {
    const used = [...css.matchAll(/hsl\(var\(--([\w-]+)\)/g)].map((match) => match[1]);
    const missing = [...new Set(used)].filter((name) => !variables.has(name) && !/^chart-[1-5]$/.test(name));
    expect(used.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
