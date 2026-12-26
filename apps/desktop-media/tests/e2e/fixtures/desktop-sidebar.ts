import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";

/** The one place for locators of the navigation panel and of the page beside it. */

export function mainDesktopSidebar(page: Page): Locator {
  return page.locator('[data-sidebar="sidebar"]');
}

export function mainPanel(page: Page): Locator {
  return page.locator(".main-panel");
}

/** The bar above every page. `mainPanel` is the page below it. */
export function pageBar(page: Page): Locator {
  return page.locator("main > header");
}

/** The one title of the open page. */
export function pageTitle(page: Page, name: string | RegExp): Locator {
  return pageBar(page).getByRole("heading", { level: 1, name, exact: typeof name === "string" });
}

/** The entries of the panel are links. Folders, albums and the toggles are buttons. */
export function sidebarButton(page: Page, name: string): Locator {
  const panel = mainDesktopSidebar(page);
  return panel.getByRole("link", { name, exact: true }).or(panel.getByRole("button", { name, exact: true }));
}

/** Chooses the layout in the menu of the panel, as a user does. The panel must be visible. */
export async function setSidebarLayout(page: Page, layout: "Expanded" | "Icons only"): Promise<void> {
  await sidebarButton(page, "Sidebar display").click();
  await page.getByRole("menuitemradio", { name: layout, exact: true }).click();
  await expect(page.locator("[data-layout]")).toHaveAttribute("data-layout", layout === "Expanded" ? "expanded" : "icon");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** Only for the expanded layout. In icons only, the same button widens the panel. */
export async function hideSidebar(page: Page): Promise<void> {
  await page.locator('[data-sidebar="header"]').getByRole("button", { name: "Toggle sidebar" }).click();
  await expect(page.locator("[data-panel-visible]")).toHaveAttribute("data-panel-visible", "false");
}

export async function showSidebar(page: Page): Promise<void> {
  await page.locator("main > header").getByRole("button", { name: "Toggle sidebar" }).click();
  await expect(page.locator("[data-panel-visible]")).toHaveAttribute("data-panel-visible", "true");
}

/** Clicks a library folder. Its row shows the short name, but the name of the button is the full path. */
export async function clickSidebarLibraryRoot(page: Page, libraryRootPath: string): Promise<void> {
  await page.keyboard.press("Escape");
  const btn = mainDesktopSidebar(page).getByRole("button", { name: path.normalize(libraryRootPath), exact: true });
  await btn.waitFor({ state: "visible", timeout: 60_000 });
  await expect(async () => {
    await btn.click({ timeout: 15_000 });
  }).toPass({ timeout: 60_000 });
}
