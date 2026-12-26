import fs from "node:fs";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";

export interface StyleSnapshotEntry {
  path: string; // tag:nth-child chain from <body>, stable across class changes
  className: string;
  text: string; // own text nodes, trimmed, max 80 characters
  rect: { x: number; y: number; width: number; height: number };
  styles: Record<string, string>;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface CaptureOptions {
  tall?: boolean;
  /** Wins over `tall`. */
  size?: ViewportSize;
  /** The pointer is on it. Without it, the pointer is in the corner. */
  hover?: Locator;
}

export const VISUAL_VIEWPORT: ViewportSize = { width: 1600, height: 1000 };
/** The smallest window the design supports. */
export const SMALL_VIEWPORT: ViewportSize = { width: 1024, height: 720 };
const TALL_VIEWPORT = { width: 1600, height: 3000 };
const FREEZE_CSS = "*,*::before,*::after{transition:none!important;animation:none!important}";
const SETTLE_INTERVAL_MS = 500;
const SETTLE_MAX_ATTEMPTS = 40;

/** Runs in the page, so it must not reference anything outside its own body. */
function collectStyleSnapshot(): StyleSnapshotEntry[] {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  context.canvas.width = 1;
  context.canvas.height = 1;
  /** v4 returns `oklab(...)`, so every color goes through a 1x1 canvas and comes out as `r,g,b,a`. */
  const toRgba = (color: string): string => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return `${r},${g},${b},${Math.round((a! / 255) * 1000) / 1000}`;
  };
  const colorFunction = /\b(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch|color)\([^()]*\)/g;
  const convertColors = (value: string): string => value.replace(colorFunction, toRgba);
  const convertShadow = (value: string): string => {
    const layers = value
      .split(/,(?![^(]*\))/)
      .map((layer) => convertColors(layer.trim()))
      .filter((layer) => !/\d+,\d+,\d+,0(?![.\d])/.test(layer));
    return layers.join(", ") || "none";
  };
  const properties = [
    "display", "font-size", "font-weight", "line-height", "letter-spacing", "color",
    "background-color", "padding-top", "padding-right", "padding-bottom", "padding-left",
    "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
    "border-top-left-radius", "box-shadow", "opacity", "cursor", "outline-style",
    "backdrop-filter", "filter",
  ];
  const pathOf = (element: Element): string => {
    const parts: string[] = [];
    for (let node: Element = element; node !== document.body; node = node.parentElement!) {
      const index = Array.prototype.indexOf.call(node.parentElement!.children, node) + 1;
      parts.unshift(`${node.tagName.toLowerCase()}:nth-child(${index})`);
    }
    return ["body", ...parts].join(">");
  };
  const round = (value: number): number => Math.round(value * 100) / 100;

  const entries: StyleSnapshotEntry[] = [];
  for (const element of [document.body, ...document.body.querySelectorAll("*")]) {
    const box = element.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const computed = getComputedStyle(element);
    const styles: Record<string, string> = {};
    for (const property of properties) {
      const value = computed.getPropertyValue(property);
      styles[property] = property === "box-shadow" ? convertShadow(value) : convertColors(value);
    }
    for (const side of ["top", "right", "bottom", "left"]) {
      if (parseFloat(styles[`border-${side}-width`]!) > 0) {
        styles[`border-${side}-color`] = toRgba(computed.getPropertyValue(`border-${side}-color`));
      }
    }
    if (element.tagName === "INPUT" || element.tagName === "TEXTAREA") {
      styles["placeholder-color"] = toRgba(getComputedStyle(element, "::placeholder").color);
    }
    const ownText = [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent ?? "")
      .join("");
    entries.push({
      path: pathOf(element),
      className: element.getAttribute("class") ?? "",
      text: ownText.trim().slice(0, 80),
      rect: { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) },
      styles,
    });
  }
  return entries;
}

async function waitForFontsAndImages(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForFunction(() =>
    [...document.images].every((image) => {
      const box = image.getBoundingClientRect();
      const visible =
        box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 &&
        box.top < window.innerHeight && box.left < window.innerWidth;
      return !visible || image.complete;
    }),
  );
}

/** Collects until two snapshots in a row are equal, so late content does not become noise. */
async function collectSettledSnapshot(page: Page, name: string): Promise<StyleSnapshotEntry[]> {
  let previous = "";
  for (let attempt = 0; attempt < SETTLE_MAX_ATTEMPTS; attempt += 1) {
    await waitForFontsAndImages(page);
    const snapshot = await page.evaluate(collectStyleSnapshot);
    const serialized = JSON.stringify(snapshot);
    if (serialized === previous) return snapshot;
    previous = serialized;
    await page.waitForTimeout(SETTLE_INTERVAL_MS);
  }
  throw new Error(`Screen ${name} did not settle`);
}

export async function captureScreen(
  page: Page,
  outDir: string,
  name: string,
  options?: CaptureOptions,
): Promise<void> {
  await page.setViewportSize(options?.size ?? (options?.tall ? TALL_VIEWPORT : VISUAL_VIEWPORT));
  const freeze = await page.addStyleTag({ content: FREEZE_CSS });
  if (options?.hover) await options.hover.hover();
  else await page.mouse.move(0, 0);
  const snapshot = await collectSettledSnapshot(page, name);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${name}.json`), `${JSON.stringify(snapshot, null, 1)}\n`);
  await page.screenshot({ path: path.join(outDir, `${name}.png`), animations: "disabled", caret: "hide" });
  await freeze.evaluate((node) => (node as Element).remove());
  await page.setViewportSize(VISUAL_VIEWPORT);
}
