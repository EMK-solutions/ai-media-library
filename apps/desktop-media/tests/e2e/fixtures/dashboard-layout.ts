import { expect, type Page } from "@playwright/test";
import { mainPanel, sidebarButton } from "./desktop-sidebar";

/** Chooses the look of the folder dashboard in Settings, as a user does, then shows the folders again. */
export async function chooseDashboardLayout(page: Page, layout: "Compact cards" | "Classic"): Promise<void> {
  await sidebarButton(page, "Settings").click();
  const settings = mainPanel(page);
  const select = settings.getByRole("combobox", { name: /^Dashboard layout/ });
  if (!(await select.isVisible())) {
    await settings.getByText("Folder scanning, file metadata and Geo-location", { exact: true }).click();
  }
  await select.selectOption({ label: layout });
  await expect(select.locator("option:checked")).toHaveText(layout);
  await sidebarButton(page, "Folders").click();
}
