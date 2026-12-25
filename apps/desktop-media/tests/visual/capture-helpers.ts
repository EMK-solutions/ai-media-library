import type { Locator, Page } from "@playwright/test";
import { expect } from "../e2e/fixtures/app-fixture";
import { mainDesktopSidebar } from "../e2e/fixtures/desktop-sidebar";
import { captureScreen, SMALL_VIEWPORT, VISUAL_VIEWPORT, type CaptureOptions } from "../e2e/fixtures/visual-capture";

function requiredOutDir(): string {
  const value = process.env.EMK_VISUAL_OUT_DIR?.trim();
  if (!value) throw new Error("Set EMK_VISUAL_OUT_DIR to an absolute folder path");
  return value;
}

const outDir = requiredOutDir();

export function capture(page: Page, name: string, options?: CaptureOptions): Promise<void> {
  return captureScreen(page, outDir, name, options);
}

/** One picture in the normal window and one in the smallest window the design supports. */
export async function captureBothSizes(page: Page, name: string): Promise<void> {
  await capture(page, name);
  await capture(page, `${name}-small`, { size: SMALL_VIEWPORT });
}

export function sidebarButton(page: Page, name: string): Locator {
  return mainDesktopSidebar(page).getByRole("button", { name, exact: true });
}

export function mainPanel(page: Page): Locator {
  return page.locator("main.main-panel");
}

/** Call before each test: sets the size and waits until the app has read its settings. */
export async function prepareWindow(page: Page): Promise<void> {
  await page.setViewportSize(VISUAL_VIEWPORT);
  // The app reads its settings 50ms after start and then replaces the library list with the stored
  // one, so a folder added before that disappears again. The second read returns after the app's.
  await page.waitForTimeout(500);
  await page.evaluate(async () => {
    await window.desktopApi.getSettings();
  });
}

/**
 * The progress dock keeps the scan card only when that scan changed the catalog, and which scan
 * does so differs between runs. Screen 33 covers the dock, so the card is closed here.
 */
export async function dismissScanCard(page: Page): Promise<void> {
  await page.waitForTimeout(1_000);
  const close = page.getByRole("button", { name: "Close metadata scan status" });
  if (await close.isVisible()) await close.click();
  await expect(page.getByRole("region", { name: "Background operations idle" })).toBeAttached();
}

/** Reads the coverage again and returns the status line above the grid. */
export async function refreshPipelineStrip(page: Page): Promise<Locator> {
  const strip = mainPanel(page).locator("[aria-busy]", { hasText: "Dashboard" });
  await strip.getByRole("button", { name: "Refresh" }).click();
  await expect(strip).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });
  return strip;
}

/** The status line above the grid shows spinners until the coverage query returns. */
export async function waitForPipelineStrip(page: Page): Promise<void> {
  const strip = await refreshPipelineStrip(page);
  await expect(strip.locator('[data-status="notStarted"]').first()).toBeVisible({ timeout: 60_000 });
}

export async function waitForNoSpinner(scope: Locator): Promise<void> {
  await expect(scope.locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
}

export async function openAllDetails(scope: Locator): Promise<void> {
  await scope.locator("details").evaluateAll((elements) => {
    for (const element of elements) (element as HTMLDetailsElement).open = true;
  });
}
