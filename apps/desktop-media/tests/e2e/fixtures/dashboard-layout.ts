import { expect, type Page } from "@playwright/test";

/** Chooses the look of the folder dashboard in Settings, as a user does, then shows the folders again. */
export async function chooseDashboardLayout(page: Page, layout: "Compact cards" | "Classic"): Promise<void> {
  await page.getByRole("navigation").getByText("Settings", { exact: true }).click();
  const settings = page.locator("main.main-panel");
  const select = settings.getByRole("combobox", { name: /^Dashboard layout/ });
  if (!(await select.isVisible())) {
    await settings.getByText("Folder scanning, file metadata and Geo-location", { exact: true }).click();
  }
  await select.selectOption({ label: layout });
  await expect(select.locator("option:checked")).toHaveText(layout);
  await page.getByRole("navigation").getByRole("button", { name: "Folders", exact: true }).click();
}
