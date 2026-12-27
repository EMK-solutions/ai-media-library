import { test, expect } from "../e2e/fixtures/app-fixture";
import { mainDesktopSidebar, mainPanel } from "../e2e/fixtures/desktop-sidebar";

test.describe("App launch", () => {
  test("renders the main shell with sidebar and content area", async ({ mainWindow }) => {
    const sidebar = mainDesktopSidebar(mainWindow);
    await expect(sidebar).toBeVisible();

    await expect(mainPanel(mainWindow)).toBeVisible();
  });

  test("shows empty state prompting folder selection", async ({ mainWindow }) => {
    await expect(mainWindow.locator(".empty-state")).toBeVisible();
  });

  test("displays the entries of the sidebar", async ({ mainWindow }) => {
    const sidebar = mainDesktopSidebar(mainWindow);
    for (const section of ["Library", "Documents", "Insights"]) {
      await expect(sidebar.getByText(section, { exact: true })).toBeVisible();
    }
    for (const entry of ["Folders", "Albums", "People", "Settings"]) {
      await expect(sidebar.getByRole("link", { name: entry, exact: true })).toBeVisible();
    }
  });
});
