import type { Page } from "@playwright/test";
import { test, expect } from "../e2e/fixtures/app-fixture";
import { pageTitle, sidebarButton } from "./fixtures/desktop-sidebar";

/** All tabs have the title "People". The tab shows which one is open. */
async function expectOpenTab(page: Page, name: string): Promise<void> {
  await expect(pageTitle(page, "People")).toBeVisible();
  await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute("aria-selected", "true");
}

test.describe("People module", () => {
  test("opens People list from sidebar; add row shows Birth date column", async ({ mainWindow }) => {
    await sidebarButton(mainWindow, "People").click();
    await expect(mainWindow.getByTestId("people-tags-list-tab")).toBeVisible();
    await expectOpenTab(mainWindow, "People");
    await mainWindow.getByRole("button", { name: "Add person" }).click();
    await expect(mainWindow.getByText("Birth date", { exact: true })).toBeVisible();
    await expect(mainWindow.getByText("YYYY-MM-DD", { exact: true })).toBeVisible();
  });

  test("People help opens from Tagged faces header and shows visual overview slide", async ({
    mainWindow,
  }) => {
    await sidebarButton(mainWindow, "People").click();
    // "Untagged faces" contains the substring "Tagged faces"; require an exact tab label match.
    await mainWindow.getByRole("tab", { name: "Tagged faces", exact: true }).click();
    await expectOpenTab(mainWindow, "Tagged faces");
    await mainWindow.getByRole("button", { name: "People & faces overview" }).click();
    await expect(
      mainWindow.getByRole("heading", { name: "People tags", exact: true }),
    ).toBeVisible();
    await expect(mainWindow.getByText("Run face detection", { exact: true })).toBeVisible();
  });

  test("Add person reveals inline row with name field", async ({ mainWindow }) => {
    await sidebarButton(mainWindow, "People").click();
    await mainWindow.getByRole("button", { name: "Add person" }).click();
    await expect(mainWindow.getByPlaceholder("Name")).toBeVisible();
    await expect(mainWindow.getByPlaceholder("YYYY-MM-DD")).toBeVisible();
  });

  test("People groups tab shows groups workspace", async ({ mainWindow }) => {
    await sidebarButton(mainWindow, "People").click();
    await mainWindow.getByRole("tab", { name: "People groups" }).click();
    await expectOpenTab(mainWindow, "People groups");
    await expect(
      mainWindow.getByText("Organize people into named groups.", { exact: false }),
    ).toBeVisible();
  });
});
